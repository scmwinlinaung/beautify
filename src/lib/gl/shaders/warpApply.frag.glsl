// P3 — applies the cached displacement field to the full-res chain.
uniform sampler2D u_tex;
uniform sampler2D u_field;
uniform float u_encode;
/** RGBA8 encode range — matches WARP_FIELD_SCALE in renderer.ts. */
uniform float u_scale;

void main() {
  vec2 raw = texture(u_field, vUv).rg;
  vec2 d = u_encode > 0.5 ? (raw * 2.0 - 1.0) * u_scale : raw;
  vec2 uv = clamp(vUv - d, vec2(0.0005), vec2(0.9995));
  outColor = vec4(texture(u_tex, uv).rgb, 1.0);
}
