import type { EditState, Rotation } from '../state/types';
import type { FilterRecipe } from './filters';
import type { EffectRecipe } from './effects';
import type { BackgroundDef } from './backgrounds';

export function rotationIndex(r: Rotation): number {
  return r === 90 ? 1 : r === 180 ? 2 : r === 270 ? 3 : 0;
}

/** Crop-space output dims in pixels for the working texture dims. */
export function cropPixelDims(state: EditState, srcW: number, srcH: number) {
  const w = state.crop.w * srcW;
  const h = state.crop.h * srcH;
  return state.rotation === 90 || state.rotation === 270 ? { w: h, h: w } : { w, h };
}

export type Uniforms = Record<string, number | number[]>;

export function getBaseUniforms(state: EditState, texW: number, texH: number): Uniforms {
  const a = state.adjustments;
  return {
    u_crop: [state.crop.x, state.crop.y, state.crop.w, state.crop.h],
    u_rot: rotationIndex(state.rotation),
    u_flipH: state.flipH ? 1 : 0,
    u_flipV: state.flipV ? 1 : 0,
    u_texel: [1 / texW, 1 / texH],
    u_exposure: a.exposure / 100,
    u_brightness: a.brightness / 100,
    u_contrast: a.contrast / 100,
    u_saturation: a.saturation / 100,
    u_temperature: a.temperature / 100,
    u_highlights: a.highlights / 100,
    u_shadows: a.shadows / 100,
    u_sharpen: Math.max(0, a.sharpen / 100),
    u_vignette: a.vignette / 100,
  };
}

export function getFilterUniforms(recipe: FilterRecipe, intensity: number): Uniforms {
  const t = Math.max(0, Math.min(1, intensity / 100));
  return {
    u_exposureAdj: (recipe.exposure ?? 0) * t,
    u_contrastAdj: (recipe.contrast ?? 0) * t,
    u_tempAdj: (recipe.temperature ?? 0) * t,
    u_vibrance: (recipe.vibrance ?? 0) * t,
    u_satJitter: (recipe.saturation ?? 0) * t,
    u_fade: (recipe.fade ?? 0) * t,
    u_shadowTint: recipe.shadowTint ?? [1, 1, 1],
    u_shadowTintAmt: (recipe.shadowTintAmt ?? 0) * t,
    u_highTint: recipe.highTint ?? [1, 1, 1],
    u_highTintAmt: (recipe.highTintAmt ?? 0) * t,
    u_mix: t,
  };
}

/** Gaussian sigma (px) for skin smoothing at a given render size — scales with
 * the target so preview and export blur the same fraction of the image. */
export function blurSigmaPx(smoothing01: number, outW: number, outH: number): number {
  return 0.009 * Math.min(outW, outH) * smoothing01;
}

export function getCompositeUniforms(
  state: EditState,
  background: BackgroundDef | null,
  compare: number,
  hasSegMask: boolean,
  effect: EffectRecipe | null,
): Uniforms {
  const cut = state.cutout;
  const bg = cut.enabled && background && hasSegMask ? background : null;
  // Blur mode: cutout pipeline active, no replacement background chosen.
  const blurBg = cut.enabled && !background && hasSegMask && cut.blur > 0;

  const fxT = Math.max(0, Math.min(1, state.effects.intensity / 100));
  const leak = effect?.leak;

  return {
    u_crop: [state.crop.x, state.crop.y, state.crop.w, state.crop.h],
    u_rot: rotationIndex(state.rotation),
    u_flipH: state.flipH ? 1 : 0,
    u_flipV: state.flipV ? 1 : 0,
    u_compare: compare,
    u_hasCutout: bg ? 1 : 0,
    u_blurBg: blurBg ? 1 : 0,
    u_bg1: bg ? bg.col1 : [0, 0, 0],
    u_bg2: bg ? (bg.col2 ?? bg.col1) : [0, 0, 0],
    u_bgGradient: bg?.kind === 'gradient' ? 1 : 0,
    u_grain: (effect?.grain ?? 0) * fxT,
    u_leakColor: leak ? leak.color : [0, 0, 0],
    u_leakDir: leak ? leak.dir : [0, 0],
    u_leakAmt: (leak ? 0.4 : 0) * fxT,
    u_fadeFx: (effect?.fade ?? 0) * fxT,
    u_bloomAmt: (effect?.bloom ?? 0) * 0.85 * fxT,
  };
}

/** Lipstick preset palette (sRGB 0..1), indexes into `retouch.lipColor`. */
export const LIP_COLORS: [number, number, number][] = [
  [0.84, 0.35, 0.42], // rose
  [0.79, 0.54, 0.46], // nude
  [0.9, 0.4, 0.36], // coral
  [0.79, 0.19, 0.25], // red
  [0.9, 0.48, 0.61], // pink
  [0.66, 0.42, 0.54], // mauve
  [0.56, 0.23, 0.34], // berry
  [0.64, 0.32, 0.26], // brick
];

/** Blush preset palette (sRGB 0..1), indexes into `retouch.blushColor`. */
export const BLUSH_COLORS: [number, number, number][] = [
  [0.91, 0.6, 0.64], // soft rose
  [0.94, 0.66, 0.54], // peach
  [0.93, 0.63, 0.75], // pink
  [0.93, 0.6, 0.52], // coral
  [0.78, 0.58, 0.68], // mauve
  [0.84, 0.63, 0.52], // tan
  [0.76, 0.51, 0.63], // berry
  [0.72, 0.49, 0.59], // plum
];

/** Paint-brush palette (sRGB 0..1), indexes into `brushColor` (uiSlice). */
export const PAINT_COLORS: [number, number, number][] = [
  [0.9, 0.25, 0.28], // red
  [0.96, 0.55, 0.2], // orange
  [0.95, 0.82, 0.25], // yellow
  [0.35, 0.75, 0.35], // green
  [0.2, 0.72, 0.7], // teal
  [0.25, 0.5, 0.9], // blue
  [0.6, 0.35, 0.85], // purple
  [0.92, 0.5, 0.72], // pink
  [0.55, 0.38, 0.28], // brown
  [0.95, 0.95, 0.95], // white
  [0.15, 0.15, 0.15], // black
];
