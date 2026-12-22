float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

// Map display uv (C space, 0..1) to source texture uv (T space)
// through the crop rect + quarter-turn rotation + flips.
vec2 cropMap(vec2 uv, vec4 crop, int rot, float flipH, float flipV) {
  float u = flipH > 0.5 ? 1.0 - uv.x : uv.x;
  float v = flipV > 0.5 ? 1.0 - uv.y : uv.y;
  vec2 p;
  if (rot == 1) p = vec2(v, 1.0 - u);
  else if (rot == 2) p = vec2(1.0 - u, 1.0 - v);
  else if (rot == 3) p = vec2(1.0 - v, u);
  else p = vec2(u, v);
  return crop.xy + p * crop.zw;
}
