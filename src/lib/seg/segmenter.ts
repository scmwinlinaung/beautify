import { ImageSegmenter, FilesetResolver } from '@mediapipe/tasks-vision';
import type { EditState } from '../../state/types';

/**
 * Lazy singleton loader for the on-device selfie segmenter (GPU → CPU fallback).
 * Self-hosted wasm + model; the PWA runtime cache keeps it available offline.
 */
let segmenterPromise: Promise<ImageSegmenter> | null = null;

export function loadSegmenter(): Promise<ImageSegmenter> {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const base = import.meta.env.BASE_URL;
      const fileset = await FilesetResolver.forVisionTasks(`${base}mediapipe/wasm`);
      const options = (delegate: 'CPU' | 'GPU') => ({
        baseOptions: { modelAssetPath: `${base}models/selfie_segmenter.tflite`, delegate },
        runningMode: 'IMAGE' as const,
        outputConfidenceMasks: true,
      });
      try {
        return await ImageSegmenter.createFromOptions(fileset, options('GPU'));
      } catch {
        return await ImageSegmenter.createFromOptions(fileset, options('CPU'));
      }
    })();
    segmenterPromise.catch(() => {
      segmenterPromise = null; // allow retry after a failed load
    });
  }
  return segmenterPromise;
}

export interface RawSegMask {
  /** Person confidence 0..1, row-major, y from top. */
  data: Float32Array;
  w: number;
  h: number;
}

/** Draws the crop region (unrotated) into a fresh ≤maxDim canvas. */
export function cropCanvas(
  bitmap: ImageBitmap,
  state: EditState,
  srcW: number,
  srcH: number,
  maxDim: number,
): HTMLCanvasElement {
  const crop = state.crop;
  const cw = Math.max(1, Math.round(crop.w * srcW));
  const ch = Math.max(1, Math.round(crop.h * srcH));
  const scale = Math.min(1, maxDim / Math.max(cw, ch));
  const dw = Math.max(32, Math.round(cw * scale));
  const dh = Math.max(32, Math.round(ch * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(
    bitmap,
    Math.round(crop.x * srcW),
    Math.round(crop.y * srcH),
    Math.round(crop.w * srcW),
    Math.round(crop.h * srcH),
    0,
    0,
    dw,
    dh,
  );
  return canvas;
}

/**
 * Segments the person in the crop region (unrotated, ≤512px) and immediately
 * copies the confidence mask out — MPMask is invalidated on the next segment()
 * call, so nothing beyond this copy may touch it.
 */
export async function segmentCrop(
  bitmap: ImageBitmap,
  state: EditState,
  srcW: number,
  srcH: number,
): Promise<RawSegMask | null> {
  const segmenter = await loadSegmenter();
  const canvas = cropCanvas(bitmap, state, srcW, srcH, 512);

  const result = segmenter.segment(canvas);
  try {
    const mask = result.confidenceMasks?.[0];
    if (!mask) return null;
    // Copy immediately — the underlying buffer dies with the result.
    return { data: new Float32Array(mask.getAsFloat32Array()), w: mask.width, h: mask.height };
  } finally {
    result.close();
  }
}
