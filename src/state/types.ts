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
  smile: number;
  /** Positive = wider-set eyes. */
  eyeDist: number;
  /** Positive = lifted outer corners. */
  eyeTilt: number;
  /** Skin tone: negative tans, positive whitens. */
  skinTone: number;
  /** Specular-shine reduction. */
  matte: number;
  /** Detail fixes */
  teeth: number;
  darkCircle: number;
  eyeBright: number;
  /** Makeup intensities 0..100. */
  lip: number;
  blush: number;
  brow: number;
  /** Palette indexes into the preset color rows (0..7). */
  lipColor: number;
  blushColor: number;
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
  smile: 0,
  eyeDist: 0,
  eyeTilt: 0,
  skinTone: 0,
  matte: 0,
  teeth: 0,
  darkCircle: 0,
  eyeBright: 0,
  lip: 0,
  blush: 0,
  brow: 0,
  lipColor: 0,
  blushColor: 0,
};

/**
 * One-tap natural look for beginners — gentle skin cleanup, a touch of light
 * and subtle makeup. Applied via applyEdit so one undo takes it all back.
 */
export const AUTO_ENHANCE: RetouchState = {
  ...NEUTRAL_RETOUCH,
  smoothing: 40,
  faceBrightness: 12,
  skinTone: 10,
  matte: 12,
  teeth: 18,
  darkCircle: 12,
  eyeBright: 18,
  slim: 12,
  eyeSize: 8,
  lip: 22,
  lipColor: 0,
  blush: 18,
  blushColor: 0,
  brow: 10,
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
