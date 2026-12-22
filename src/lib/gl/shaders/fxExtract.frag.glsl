// Bright-pass extract for bloom — keeps only near-white detail.
uniform sampler2D u_tex;
uniform float u_threshold;

void main() {
  vec3 c = texture(u_tex, vUv).rgb;
  float l = luma(c);
  float w = smoothstep(u_threshold, u_threshold + 0.18, l);
  outColor = vec4(c * w, 1.0);
}
