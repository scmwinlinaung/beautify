import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

type Delegate = 'GPU' | 'CPU';

/**
 * Lazy singleton loader for the on-device face landmarker. Self-hosted wasm +
 * model — the PWA runtime cache keeps everything available offline after
 * first use.
 *
 * Delegate handling: the first load tries GPU and falls back to CPU when
 * *creation* fails. Some devices (notably iOS WKWebView) create the GPU
 * instance fine but throw at detect() time — detectFaceData switches to
 * retryFaceLandmarkerOnCpu() in that case, and all later loads reuse CPU.
 */
const instances = new Map<Delegate, Promise<FaceLandmarker>>();
let preferred: Delegate | null = null;

function createInstance(delegate: Delegate): Promise<FaceLandmarker> {
  const base = import.meta.env.BASE_URL;
  return FilesetResolver.forVisionTasks(`${base}mediapipe/wasm`).then((fileset) =>
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: `${base}models/face_landmarker.task`, delegate },
      runningMode: 'IMAGE' as const,
      numFaces: 1,
    }),
  );
}

function loadDelegate(delegate: Delegate): Promise<FaceLandmarker> {
  let p = instances.get(delegate);
  if (!p) {
    p = createInstance(delegate);
    p.catch(() => instances.delete(delegate)); // allow retry after a failed load
    instances.set(delegate, p);
  }
  return p;
}

export function loadFaceLandmarker(): Promise<FaceLandmarker> {
  if (preferred) return loadDelegate(preferred);
  return loadDelegate('GPU').catch(() => loadDelegate('CPU'));
}

/** Drops the GPU instance and pins CPU — used after a detect-time GPU failure. */
export function retryFaceLandmarkerOnCpu(): Promise<FaceLandmarker> {
  const gpu = instances.get('GPU');
  preferred = 'CPU';
  if (gpu) {
    instances.delete('GPU');
    void gpu.then((lm) => lm.close()).catch(() => undefined);
  }
  return loadDelegate('CPU');
}
