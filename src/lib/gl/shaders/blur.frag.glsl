// Separable gaussian (linear-sampled 5-tap ≈ 9-tap). u_dir = direction * texelSize * radius.
uniform sampler2D u_tex;
uniform vec2 u_dir;

void main() {
  vec3 sum = texture(u_tex, vUv).rgb * 0.227027;
  sum += (texture(u_tex, vUv + u_dir * 1.3846154).rgb
        + texture(u_tex, vUv - u_dir * 1.3846154).rgb) * 0.3162162;
  sum += (texture(u_tex, vUv + u_dir * 3.2307692).rgb
        + texture(u_tex, vUv - u_dir * 3.2307692).rgb) * 0.0702703;
  outColor = vec4(sum, 1.0);
}
