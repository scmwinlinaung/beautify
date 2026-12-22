export type Rotation = 0 | 90 | 180 | 270;

/** Crop rect normalized (0..1) on the working texture, before rotation. */
export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Adjustments {
  brightness: number;
  contrast: number;
  saturation: number;
  exposure: number;
  temperature: number;
  sharpen: number;
  vignette: number;
  highlights: number;
  shadows: number;
}

export interface FilterState {
  id: string | null;
  /** 0..100 */
  intensity: number;
}

export interface EffectState {
  id: string | null;
  /** 0..100 */
  intensity: number;
}

export interface RetouchState {
  /** 0..100 each */
  smoothing: number;
  faceBrightness: number;
  eyeSize: number;
  slim: number;
  /** Face reshape */
  jaw: number;
  cheek: number;
  chin: number;
  nose: number;
  mouthWidth: number;
  forehead: number;
  /** Detail fixes */
  teeth: number;
  darkCircle: number;
}

export interface CutoutState {
  enabled: boolean;
  backgroundId: string | null;
  /** 0..100 */
  feather: number;
  /** Portrait background blur strength 0..100 (blur mode when backgroundId is null). */
  blur: number;
}

export interface EditState {
  crop: CropRect;
  rotation: Rotation;
  flipH: boolean;
  flipV: boolean;
  adjustments: Adjustments;
  filter: FilterState;
  effects: EffectState;
  retouch: RetouchState;
  cutout: CutoutState;
}

export const NEUTRAL_ADJUSTMENTS: Adjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  temperature: 0,
  sharpen: 0,
  vignette: 0,
  highlights: 0,
  shadows: 0,
};

export const NEUTRAL_RETOUCH: RetouchState = {
  smoothing: 0,
  faceBrightness: 0,
  eyeSize: 0,
  slim: 0,
  jaw: 0,
  cheek: 0,
  chin: 0,
  nose: 0,
  mouthWidth: 0,
  forehead: 0,
  teeth: 0,
  darkCircle: 0,
};

export const DEFAULT_EDIT_STATE: EditState = {
  crop: { x: 0, y: 0, w: 1, h: 1 },
  rotation: 0,
  flipH: false,
  flipV: false,
  adjustments: { ...NEUTRAL_ADJUSTMENTS },
  filter: { id: null, intensity: 100 },
  effects: { id: null, intensity: 100 },
  retouch: { ...NEUTRAL_RETOUCH },
  cutout: { enabled: false, backgroundId: null, feather: 30, blur: 50 },
};

export type ToolId = 'adjust' | 'filters' | 'effects' | 'crop' | 'retouch' | 'cutout';

export type ModelLoadState = 'idle' | 'downloading' | 'loading' | 'ready' | 'error';
