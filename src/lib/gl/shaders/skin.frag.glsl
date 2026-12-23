// P4c — edge-aware skin smoothing, masked to the skin region, plus detail
// fixes: teeth whitening (detail.r) and dark-circle correction (detail.g).
// All mask channels are display-uv aligned with vUv.
//
// Smoothing strategy (Hypic-style "even out, keep texture"):
//  1. structure gate — a strong full-res local gradient (nostril rims,
//     jawline, glasses, hair strands) damps the blend so features stay sharp;
//  2. detail soft-threshold — pore-level high frequency is re-injected, so
//     skin keeps texture, while blemish rims (large |o-b|) are not re-added;
//  3. the low-frequency blotches themselves average away in u_blur.
uniform sampler2D u_sharp;
uniform sampler2D u_blur;
uniform sampler2D u_mask;
uniform sampler2D u_detail;
uniform vec2 u_texel;
uniform float u_smooth;
uniform float u_bright;
uniform float u_teeth;
uniform float u_dark;
uniform float u_tone;
uniform float u_matte;

void main() {
  vec3 o = texture(u_sharp, vUv).rgb;
  vec3 b = texture(u_blur, vUv).rgb;
  // Mask confidence lives in the ALPHA channel (both the procedural oval mask
  // and the AI-refined one are white-with-alpha canvases); RGB is opaque white.
  float m = texture(u_mask, vUv).a;
  vec2 d = texture(u_detail, vUv).rg;
  float yc = luma(o);

  // Structure gate: 4 diagonal taps at ~1.6-texel radius.
  float g = abs(luma(texture(u_sharp, vUv + u_texel * vec2( 1.6,  1.6)).rgb) - yc);
  g = max(g, abs(luma(texture(u_sharp, vUv + u_texel * vec2(-1.6,  1.6)).rgb) - yc));
  g = max(g, abs(luma(texture(u_sharp, vUv + u_texel * vec2( 1.6, -1.6)).rgb) - yc));
  g = max(g, abs(luma(texture(u_sharp, vUv + u_texel * vec2(-1.6, -1.6)).rgb) - yc));
  float structure = clamp((g - 0.05) / 0.09, 0.0, 1.0);

  // Per-pixel detail threshold — no halos.
  vec3 hi = o - b;
  float keepHi = 1.0 - smoothstep(0.05, 0.12, length(hi));

  // Edge-aware blend + texture re-injection.
  float k = m * u_smooth * 0.9 * (1.0 - 0.85 * structure);
  vec3 c = mix(o, b, k);
  c += hi * keepHi * k * 1.15;

  // Highlight-safe face brightness: soft knee + a small shadow lift.
  float br = u_bright * 0.16 * m;
  float knee = 1.0 - smoothstep(0.55, 0.95, yc);
  c *= 1.0 + br * knee;
  c += br * 0.2 * knee * (1.0 - yc);

  // Skin tone: signed — positive whitens (highlight-safe lift + slight
  // desaturation), negative tans (darkens + gentle warm shift).
  if (abs(u_tone) > 0.001) {
    float tone = u_tone * m;
    if (tone > 0.0) {
      c *= 1.0 + tone * 0.14 * (1.0 - smoothstep(0.6, 0.95, yc));
      c = mix(c, vec3(luma(c)), tone * 0.15);
    } else {
      float t = -tone;
      c *= 1.0 - t * 0.12;
      c.r += t * 0.035 * (1.0 - yc);
      c.b -= t * 0.035 * (1.0 - yc);
    }
  }

  // Matte: de-shine — take the hue from the local average (u_blur has the
  // specular averaged into the surrounding skin; the renderer guarantees a
  // minimum sigma when matte is active), then roll its brightness partway
  // back toward the midtone so the spot blends in without going green.
  if (u_matte > 0.001) {
    float shine = smoothstep(0.6, 0.92, yc) * u_matte * m;
    vec3 deShine = mix(c, b, 0.85);
    float lTarget = mix(luma(c), 0.62 + (luma(c) - 0.62) * 0.45, shine);
    deShine *= lTarget / max(luma(deShine), 1e-3);
    c = mix(c, deShine, shine * 0.9);
  }

  // Teeth whitening: pull yellow toward neutral and lift shadowed teeth.
  if (u_teeth > 0.001 && d.r > 0.001) {
    // Blue/yellow axis of the color-opponent model: high = yellow.
    float by = o.r + o.g - 2.0 * o.b;
    vec3 whitened = o - vec3(0.5, 0.5, -0.5) * by * 0.6;
    whitened += (0.55 - yc) * 0.3 * step(yc, 0.55);
    c = mix(c, whitened, d.r * u_teeth);
  }

  // Dark circles: brighten and slightly desaturate under the eyes.
  if (u_dark > 0.001 && d.g > 0.001) {
    float lift = u_dark * 0.22 * d.g;
    vec3 fixedC = c * (1.0 + lift / max(yc, 0.08));
    float gAvg = dot(c, vec3(0.333));
    fixedC = mix(fixedC, vec3(gAvg), 0.25 * u_dark * d.g);
    c = fixedC;
  }

  outColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
