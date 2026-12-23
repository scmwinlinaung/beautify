// Manual brush pass (B612-style finger retouch): the user-painted effects
// mask (r = smooth, g = whiten, b = spot blur) and paint layer (rgb = color,
// a = coverage) are display-uv aligned with vUv, rasterized from strokes in
// src/lib/brush/strokes.ts. u_blur is a fresh half-res blur of the incoming
// (post-makeup) texture — black when no smooth/blur strokes exist.
uniform sampler2D u_tex;
uniform sampler2D u_fx;
uniform sampler2D u_paint;
uniform sampler2D u_blur;

void main() {
  vec3 c = texture(u_tex, vUv).rgb;
  vec3 fx = texture(u_fx, vUv).rgb;
  vec4 p = texture(u_paint, vUv);

  // Smooth: mild blend toward the local average — evens blemishes but keeps
  // more structure than the spot blur.
  if (fx.r > 0.001) {
    c = mix(c, texture(u_blur, vUv).rgb, fx.r * 0.6);
  }

  // Whiten: highlight-safe lift + slight desaturation (same knee as the
  // skin pass's tone whiten).
  if (fx.g > 0.001) {
    float y = luma(c);
    c *= 1.0 + fx.g * 0.14 * (1.0 - smoothstep(0.6, 0.95, y));
    c = mix(c, vec3(luma(c)), fx.g * 0.2);
  }

  // Spot blur: strong local blur (B612's blur brush feel).
  if (fx.b > 0.001) {
    c = mix(c, texture(u_blur, vUv).rgb, fx.b * 0.92);
  }

  // Paint: color deposited by the finger, coverage in alpha.
  if (p.a > 0.001) {
    c = mix(c, p.rgb, p.a * 0.9);
  }

  outColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}
