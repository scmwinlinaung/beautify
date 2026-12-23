// Builds the face-warp displacement field at low res (M4).
// Each texel = inverse-map displacement in normalized uv units:
//   source uv = display uv - displacement
// Made of control-point translation warps (face slim) + radial magnify warps (eyes).
// Falloff distances are computed in "square" space (sq.x = uv.x * u_aspect) so
// that radii are circular on screen; u_delta/u_radius/u_eyeR are sq units.
#define MAX_CTRL 40
uniform int u_count;
uniform vec2 u_src[MAX_CTRL];
uniform vec2 u_delta[MAX_CTRL];
uniform float u_radius[MAX_CTRL];
uniform int u_eyeCount;
uniform vec2 u_eyeC[2];
uniform float u_eyeScale[2];
uniform float u_eyeR[2];
/** 1 when the field target is RGBA8 (no float-color ext): encode disp/scale. */
uniform float u_encode;
/** RGBA8 encode range — matches WARP_FIELD_SCALE in renderer.ts. */
uniform float u_scale;
/** Display-space width/height. */
uniform float u_aspect;

vec2 toSq(vec2 uv) {
  return vec2(uv.x * u_aspect, uv.y);
}

void main() {
  vec2 p = toSq(vUv);
  vec2 disp = vec2(0.0);

  for (int i = 0; i < MAX_CTRL; i++) {
    if (i >= u_count) break;
    vec2 d = (p - toSq(u_src[i])) / u_radius[i];
    float d2 = dot(d, d);
    if (d2 < 1.0) {
      float w = 1.0 - d2;
      w *= w;
      disp += u_delta[i] * w;
    }
  }
  for (int i = 0; i < 2; i++) {
    if (i >= u_eyeCount) break;
    vec2 v = p - toSq(u_eyeC[i]);
    float d2 = dot(v, v) / (u_eyeR[i] * u_eyeR[i]);
    if (d2 < 1.0) {
      float w = 1.0 - d2;
      w *= w;
      disp += v * (1.0 - 1.0 / u_eyeScale[i]) * w;
    }
  }

  // Back to uv units (x compensates for the aspect stretch).
  vec2 e = vec2(disp.x / u_aspect, disp.y);
  if (u_encode > 0.5) e = clamp(e / u_scale, -1.0, 1.0) * 0.5 + 0.5;
  outColor = vec4(e, 0.0, 1.0);
}
