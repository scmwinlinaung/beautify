import quadVertRaw from './quad.vert.glsl?raw';
import commonRaw from './common.glsl?raw';
import baseRaw from './base.frag.glsl?raw';
import filterRaw from './filter.frag.glsl?raw';
import blurRaw from './blur.frag.glsl?raw';
import warpFieldRaw from './warpField.frag.glsl?raw';
import warpApplyRaw from './warpApply.frag.glsl?raw';
import skinRaw from './skin.frag.glsl?raw';
import makeupRaw from './makeup.frag.glsl?raw';
import brushRaw from './brush.frag.glsl?raw';
import compositeRaw from './composite.frag.glsl?raw';
import copyRaw from './copy.frag.glsl?raw';
import fxExtractRaw from './fxExtract.frag.glsl?raw';

export const QUAD_VERT = quadVertRaw;

// Fragment-side interface of the fullscreen quad: quad.vert writes vUv,
// every fragment pass reads it and writes the single out color.
const FRAG_HEADER =
  '#version 300 es\nprecision highp float;\nprecision highp int;\n\nin vec2 vUv;\nout vec4 outColor;\n\n';
const frag = (body: string) => `${FRAG_HEADER}${commonRaw}\n${body}`;

export const BASE_FRAG = frag(baseRaw);
export const FILTER_FRAG = frag(filterRaw);
export const BLUR_FRAG = frag(blurRaw);
export const WARP_FIELD_FRAG = frag(warpFieldRaw);
export const WARP_APPLY_FRAG = frag(warpApplyRaw);
export const SKIN_FRAG = frag(skinRaw);
export const MAKEUP_FRAG = frag(makeupRaw);
export const BRUSH_FRAG = frag(brushRaw);
export const COMPOSITE_FRAG = frag(compositeRaw);
export const COPY_FRAG = frag(copyRaw);
export const FX_EXTRACT_FRAG = frag(fxExtractRaw);
