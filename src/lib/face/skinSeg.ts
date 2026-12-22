import { ImageSegmenter, FilesetResolver } from '@mediapipe/tasks-vision';
import type { EditState } from '../../state/types';
import { cropCanvas } from '../seg/segmenter';
import { CLASS_BODY_SKIN, CLASS_FACE_SKIN, combineSkin } from './skinCombine';

/**
 * Lazy singleton loader for MediaPipe's open-source multiclass selfie model
 * (selfie_multiclass_256x256.tflite, Apache-2.0, self-hosted like the other
 * models). Per-pixel skin classification upgrades the retouch mask from the
 * geometric-oval approximation to real skin coverage — hair, eyebrows, lips
 * and eyes come out of the smoothing region automatically.
 */
let skinSegPromise: Promise<ImageSegmenter> | null = null;

export function loadSkinSegmenter(): Promise<ImageSegmenter> {
  if (!skinSegPromise) {
    skinSegPromise = (async () => {
      const base = import.meta.env.BASE_URL;
      const fileset = await FilesetResolver.forVisionTasks(`${base}mediapipe/wasm`);
      const options = (delegate: 'CPU' | 'GPU') => ({
        baseOptions: {
          modelAssetPath: `${base}models/selfie_multiclass_256x256.tflite`,
          delegate,
        },
        runningMode: 'IMAGE' as const,
        outputConfidenceMasks: true,
      });
      try {
        return await ImageSegmenter.createFromOptions(fileset, options('GPU'));
      } catch {
        return await ImageSegmenter.createFromOptions(fileset, options('CPU'));
      }
    })();
    skinSegPromise.catch(() => {
      skinSegPromise = null; // allow retry after a failed load
    });
  }
  return skinSegPromise;
}

export interface SkinProb {
  /** Combined skin confidence 0..1, row-major, y from top. */
  data: Float32Array;
  w: number;
  h: number;
}

/**
 * Runs the multiclass segmenter on the crop region (≤512px) and copies the
 * combined skin confidence out — MPMask buffers are invalidated by close(),
 * so nothing beyond this copy may touch them.
 */
export async function segmentSkinCrop(
  bitmap: ImageBitmap,
  state: EditState,
  srcW: number,
  srcH: number,
): Promise<SkinProb | null> {
  const segmenter = await loadSkinSegmenter();
  const canvas = cropCanvas(bitmap, state, srcW, srcH, 512);

  const result = segmenter.segment(canvas);
  try {
    const masks = result.confidenceMasks;
    const face = masks?.[CLASS_FACE_SKIN];
    const body = masks?.[CLASS_BODY_SKIN];
    if (!face || !body) return null;
    // Copy immediately — the underlying buffers die with the result.
    return {
      data: combineSkin(
        new Float32Array(face.getAsFloat32Array()),
        new Float32Array(body.getAsFloat32Array()),
      ),
      w: face.width,
      h: face.height,
    };
  } finally {
    result.close();
  }
}
