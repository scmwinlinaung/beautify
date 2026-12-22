import type { EditState, Rotation } from '../state/types';
import type { FilterRecipe } from './filters';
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
): Uniforms {
  const bg = state.cutout.enabled && background && hasSegMask ? background : null;
  return {
    u_crop: [state.crop.x, state.crop.y, state.crop.w, state.crop.h],
    u_rot: rotationIndex(state.rotation),
    u_flipH: state.flipH ? 1 : 0,
    u_flipV: state.flipV ? 1 : 0,
    u_compare: compare,
    u_hasCutout: bg ? 1 : 0,
    u_bg1: bg ? bg.col1 : [0, 0, 0],
    u_bg2: bg ? (bg.col2 ?? bg.col1) : [0, 0, 0],
    u_bgGradient: bg?.kind === 'gradient' ? 1 : 0,
  };
}
