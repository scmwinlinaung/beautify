// P1 — crop transform + manual adjustments. Samples the immutable source texture.
uniform sampler2D u_tex;
uniform vec4 u_crop;
uniform int u_rot;
uniform float u_flipH;
uniform float u_flipV;
uniform vec2 u_texel;
uniform float u_exposure;
uniform float u_brightness;
uniform float u_contrast;
uniform float u_saturation;
uniform float u_temperature;
uniform float u_highlights;
uniform float u_shadows;
uniform float u_sharpen;
uniform float u_vignette;

void main() {
  vec2 uv = cropMap(vUv, u_crop, u_rot, u_flipH, u_flipV);
  vec3 c = texture(u_tex, uv).rgb;

  if (u_sharpen > 0.001) {
    vec2 tx = u_texel;
    vec3 nb = texture(u_tex, uv + vec2(tx.x, 0.0)).rgb
            + texture(u_tex, uv - vec2(tx.x, 0.0)).rgb
            + texture(u_tex, uv + vec2(0.0, tx.y)).rgb
            + texture(u_tex, uv - vec2(0.0, tx.y)).rgb;
    c = clamp(c + (c - nb * 0.25) * (u_sharpen * 1.5), 0.0, 1.0);
  }

  c *= exp2(u_exposure);

  float l = luma(c);
  float hw = smoothstep(0.45, 1.0, l);
  float sw = 1.0 - smoothstep(0.0, 0.55, l);
  c *= 1.0 + u_highlights * hw * 0.5 + u_shadows * sw * 0.45;

  c = (c - 0.5) * (1.0 + u_contrast * 0.6) + 0.5;
  c += u_brightness * 0.15;

  c.r += u_temperature * 0.07;
  c.b -= u_temperature * 0.07;

  c = mix(vec3(luma(c)), c, 1.0 + u_saturation);

  if (abs(u_vignette) > 0.001) {
    float d = length(vUv - 0.5) * 1.4142;
    c *= 1.0 - u_vignette * smoothstep(0.35, 1.15, d) * 0.85;
  }

  outColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
