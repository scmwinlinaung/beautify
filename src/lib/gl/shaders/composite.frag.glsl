// P5 — cutout background composite + press-and-hold compare, to screen/export.
uniform sampler2D u_tex;
uniform sampler2D u_orig;
uniform sampler2D u_mask;
uniform vec4 u_crop;
uniform int u_rot;
uniform float u_flipH;
uniform float u_flipV;
uniform float u_compare;
uniform float u_hasCutout;
uniform vec3 u_bg1;
uniform vec3 u_bg2;
uniform float u_bgGradient;

void main() {
  vec3 c = texture(u_tex, vUv).rgb;

  if (u_hasCutout > 0.5) {
    float a = texture(u_mask, vUv).r;
    vec3 bg = u_bgGradient > 0.5 ? mix(u_bg1, u_bg2, (vUv.x + vUv.y) * 0.5) : u_bg1;
    c = mix(bg, c, a);
  }

  vec3 orig = texture(u_orig, cropMap(vUv, u_crop, u_rot, u_flipH, u_flipV)).rgb;
  outColor = vec4(mix(c, orig, u_compare), 1.0);
}
