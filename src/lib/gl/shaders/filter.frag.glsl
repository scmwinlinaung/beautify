// P2 — parametric filter preset, mixed toward identity by intensity.
uniform sampler2D u_tex;
uniform float u_exposureAdj;
uniform float u_contrastAdj;
uniform float u_tempAdj;
uniform float u_vibrance;
uniform float u_satJitter;
uniform float u_fade;
uniform vec3 u_shadowTint;
uniform float u_shadowTintAmt;
uniform vec3 u_highTint;
uniform float u_highTintAmt;
uniform float u_mix;

void main() {
  vec3 orig = texture(u_tex, vUv).rgb;
  vec3 c = orig;

  c *= exp2(u_exposureAdj);
  c = (c - 0.5) * (1.0 + u_contrastAdj) + 0.5;
  c.r += u_tempAdj * 0.07;
  c.b -= u_tempAdj * 0.07;

  if (u_vibrance > 0.001) {
    float mx = max(c.r, max(c.g, c.b));
    float mn = min(c.r, min(c.g, c.b));
    c = mix(vec3(luma(c)), c, 1.0 + u_vibrance * (1.0 - (mx - mn)));
  }
  if (abs(u_satJitter) > 0.001) {
    c = mix(vec3(luma(c)), c, 1.0 + u_satJitter);
  }
  if (u_fade > 0.001) {
    c = c * (1.0 - 0.14 * u_fade) + 0.06 * u_fade;
  }
  if (u_shadowTintAmt > 0.001) {
    float sw = 1.0 - smoothstep(0.0, 0.55, luma(c));
    c = mix(c, c * u_shadowTint * 2.0, sw * u_shadowTintAmt);
  }
  if (u_highTintAmt > 0.001) {
    float hw = smoothstep(0.45, 1.0, luma(c));
    c = mix(c, c * u_highTint * 2.0, hw * u_highTintAmt);
  }

  outColor = vec4(clamp(mix(orig, c, u_mix), 0.0, 1.0), 1.0);
}
