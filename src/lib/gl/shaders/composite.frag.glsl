// P5 — cutout background composite, portrait blur, effects, press-and-hold
// compare, to screen/export. Effect uniforms land BEFORE the compare mix so
// the compare always shows the clean original.
uniform sampler2D u_tex;
uniform sampler2D u_orig;
uniform sampler2D u_mask;
uniform sampler2D u_bokeh;
uniform sampler2D u_bloom;
uniform vec4 u_crop;
uniform int u_rot;
uniform float u_flipH;
uniform float u_flipV;
uniform float u_compare;
uniform float u_hasCutout;
uniform float u_blurBg;
uniform vec3 u_bg1;
uniform vec3 u_bg2;
uniform float u_bgGradient;
uniform float u_grain;
uniform vec3 u_leakColor;
uniform vec2 u_leakDir;
uniform float u_leakAmt;
uniform float u_fadeFx;
uniform vec2 u_px;
uniform float u_bloomAmt;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  vec3 c = texture(u_tex, vUv).rgb;

  // Portrait blur: blurred backdrop under the person. Alpha is sharpened so
  // the subject edge stays crisp against the bokeh.
  if (u_blurBg > 0.5) {
    float a = smoothstep(0.3, 0.85, texture(u_mask, vUv).r);
    c = mix(texture(u_bokeh, vUv).rgb, c, a);
  } else if (u_hasCutout > 0.5) {
    float a = texture(u_mask, vUv).r;
    vec3 bg = u_bgGradient > 0.5 ? mix(u_bg1, u_bg2, (vUv.x + vUv.y) * 0.5) : u_bg1;
    c = mix(bg, c, a);
  }

  // Light leak: screen-blended diagonal gradient window.
  if (u_leakAmt > 0.001) {
    float d = dot(vUv, u_leakDir);
    float win = smoothstep(-0.35, 0.35, d) * smoothstep(1.15, 0.45, d);
    vec3 leak = u_leakColor * win * u_leakAmt;
    c = 1.0 - (1.0 - c) * (1.0 - leak);
  }

  // Bloom: screen-add of the bright-pass blur.
  if (u_bloomAmt > 0.001) {
    vec3 bl = texture(u_bloom, vUv).rgb;
    c = 1.0 - (1.0 - c) * (1.0 - bl * u_bloomAmt);
  }

  // Fade: lift blacks slightly (film look).
  if (u_fadeFx > 0.001) {
    c = mix(c, c * 0.88 + 0.10, u_fadeFx);
  }

  // Static film grain — resolution-aware hash, no time uniform.
  if (u_grain > 0.001) {
    float n = hash(floor(vUv / u_px)) - 0.5;
    c += n * u_grain * 0.22 * (1.0 - abs(2.0 * luma(c) - 1.0));
  }

  vec3 orig = texture(u_orig, cropMap(vUv, u_crop, u_rot, u_flipH, u_flipV)).rgb;
  outColor = vec4(mix(c, orig, u_compare), 1.0);
}
