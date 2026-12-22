import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

/**
 * Lazy singleton loader for the on-device face landmarker. GPU delegate with
 * CPU fallback (some Android GPUs reject the model). Self-hosted wasm + model
 * — the PWA runtime cache keeps everything available offline after first use.
 */
let landmarkerPromise: Promise<FaceLandmarker> | null = null;

export function loadFaceLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const base = import.meta.env.BASE_URL;
      const fileset = await FilesetResolver.forVisionTasks(`${base}mediapipe/wasm`);
      const options = (delegate: 'CPU' | 'GPU') => ({
        baseOptions: { modelAssetPath: `${base}models/face_landmarker.task`, delegate },
        runningMode: 'IMAGE' as const,
        numFaces: 1,
      });
      try {
        return await FaceLandmarker.createFromOptions(fileset, options('GPU'));
      } catch {
        return await FaceLandmarker.createFromOptions(fileset, options('CPU'));
      }
    })();
    landmarkerPromise.catch(() => {
      landmarkerPromise = null; // allow retry after a failed load
    });
  }
  return landmarkerPromise;
}
