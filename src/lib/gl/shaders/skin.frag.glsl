// P4c — frequency-separation skin combine, masked to the skin region,
// plus detail fixes: teeth whitening (detail.r) and dark-circle correction
// (detail.g). All mask channels are display-uv aligned with vUv.
uniform sampler2D u_sharp;
uniform sampler2D u_blur;
uniform sampler2D u_mask;
uniform sampler2D u_detail;
uniform float u_smooth;
uniform float u_bright;
uniform float u_teeth;
uniform float u_dark;

void main() {
  vec3 o = texture(u_sharp, vUv).rgb;
  vec3 b = texture(u_blur, vUv).rgb;
  float m = texture(u_mask, vUv).r;
  vec2 d = texture(u_detail, vUv).rg;

  float keep = 1.0 - m * u_smooth * 0.85;
  vec3 c = b + (o - b) * keep;
  c *= 1.0 + u_bright * 0.14 * m;

  // Teeth whitening: pull yellow toward neutral and lift shadowed teeth.
  if (u_teeth > 0.001 && d.r > 0.001) {
    float luma = dot(o, vec3(0.2126, 0.7152, 0.0722));
    // Blue/yellow axis of the color-opponent model: high = yellow.
    float by = o.r + o.g - 2.0 * o.b;
    vec3 whitened = o - vec3(0.5, 0.5, -0.5) * by * 0.6;
    whitened += (0.55 - luma) * 0.3 * step(luma, 0.55);
    c = mix(c, whitened, d.r * u_teeth);
  }

  // Dark circles: brighten and slightly desaturate under the eyes.
  if (u_dark > 0.001 && d.g > 0.001) {
    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float lift = u_dark * 0.22 * d.g;
    vec3 fixedC = c * (1.0 + lift / max(luma, 0.08));
    float g = dot(c, vec3(0.333));
    fixedC = mix(fixedC, vec3(g), 0.25 * u_dark * d.g);
    c = fixedC;
  }

  outColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
