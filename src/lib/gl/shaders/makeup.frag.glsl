// Makeup pass: lipstick (mask.r), blush (mask.g), brow darken (mask.b) and
// eye brighten (mask.a) — zones rasterized from face landmarks in
// renderMakeupMask(). Runs after the skin pass so makeup lands on the
// smoothed, warped face; all intensities are 0..1.
uniform sampler2D u_tex;
uniform sampler2D u_mask;
uniform float u_lip;
uniform vec3 u_lipColor;
uniform float u_blush;
uniform vec3 u_blushColor;
uniform float u_brow;
uniform float u_eye;

void main() {
  vec3 c = texture(u_tex, vUv).rgb;
  vec4 z = texture(u_mask, vUv);

  // Lipstick: shading-preserving tint — multiply the lip's own shading by the
  // chosen hue (keeps highlights and lip lines), tiny additive floor so deep
  // shades don't go muddy.
  if (u_lip > 0.001 && z.r > 0.001) {
    vec3 tint = c * u_lipColor * 1.9 + u_lipColor * 0.08;
    c = mix(c, tint, z.r * u_lip * 0.85);
  }

  // Blush: shading-preserving multiplicative tint — works across skin tones
  // (additive washes read as pale patches on deeper skin).
  if (u_blush > 0.001 && z.g > 0.001) {
    vec3 tinted = c * u_blushColor * 1.5;
    c = mix(c, tinted, z.g * u_blush * 0.35);
  }

  // Brows: gentle multiplicative darken (keeps hue — no gray ash), gated to
  // already-dark pixels so it deepens existing brow hair instead of painting
  // a band across the skin (also forgives glasses-occluded brow landmarks).
  if (u_brow > 0.001 && z.b > 0.001) {
    float hair = 1.0 - smoothstep(0.22, 0.5, luma(c));
    c *= 1.0 - z.b * u_brow * 0.4 * hair;
  }

  // Eye brighten: lift toward white, knee keeps speculars from blowing out.
  if (u_eye > 0.001 && z.a > 0.001) {
    c += (1.0 - luma(c)) * z.a * u_eye * 0.35;
  }

  outColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
