// P4c — frequency-separation skin combine, masked to the skin region.
uniform sampler2D u_sharp;
uniform sampler2D u_blur;
uniform sampler2D u_mask;
uniform float u_smooth;
uniform float u_bright;

void main() {
  vec3 o = texture(u_sharp, vUv).rgb;
  vec3 b = texture(u_blur, vUv).rgb;
  float m = texture(u_mask, vUv).r;

  float keep = 1.0 - m * u_smooth * 0.85;
  vec3 c = b + (o - b) * keep;
  c *= 1.0 + u_bright * 0.14 * m;

  outColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
