import { useEffect } from 'react';
import { useStore } from '../state/store';
import { rendererRef } from './useEditorRenderer';
import { detectFaceData, buildWarpParams } from '../lib/face/landmarks';
import {
  renderSkinMask,
  renderDetailMask,
  renderMakeupMask,
  refineSkinMask,
} from '../lib/face/skinMask';
import { faceDataRef } from '../lib/face/faceData';

const DETECT_DEBOUNCE_MS = 300;

/**
 * Owns the face pipeline lifecycle:
 *  - lazy-loads the landmarker when the retouch tool first opens
 *  - re-detects (debounced) on every geometry change / new document
 *  - uploads the skin mask + rebuilds the warp field from the result
 *  - refreshes the warp field live while slim/eye sliders move
 */
export function useFaceData() {
  const activeTool = useStore((s) => s.activeTool);
  const faceModel = useStore((s) => s.faceModel);
  const setFaceModel = useStore((s) => s.setFaceModel);
  const setFaceDetected = useStore((s) => s.setFaceDetected);
  const faceRetry = useStore((s) => s.faceRetry);
  const bitmap = useStore((s) => s.bitmap);
  const width = useStore((s) => s.width);
  const height = useStore((s) => s.height);
  const geometryVersion = useStore((s) => s.geometryVersion);
  const retouch = useStore((s) => s.state.retouch);

  // Load the model the first time the retouch tool opens (dynamic import keeps
  // the MediaPipe wasm glue out of the initial chunk).
  useEffect(() => {
    if (activeTool !== 'retouch' || faceModel !== 'idle') return;
    setFaceModel('loading');
    void import('../lib/face/faceLandmarker')
      .then(({ loadFaceLandmarker }) => loadFaceLandmarker())
      .then(() => setFaceModel('ready'))
      .catch(() => setFaceModel('error'));
  }, [activeTool, faceModel, setFaceModel]);

  // Re-detect whenever the document or geometry changes.
  useEffect(() => {
    faceDataRef.current = null;
    if (faceModel !== 'ready' || !bitmap || !width || !height) {
      setFaceDetected(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const { state } = useStore.getState();
          const face = await detectFaceData(bitmap, state, width, height);
          if (cancelled) return;
          faceDataRef.current = face;
          setFaceDetected(face !== null);
          const r = rendererRef.current;
          if (!r) return;
          if (face) {
            r.uploadSkinMask(renderSkinMask(face));
            r.uploadDetailMask(renderDetailMask(face));
            r.uploadMakeupMask(renderMakeupMask(face));
            r.updateWarpField(buildWarpParams(face, useStore.getState().state.retouch));
            // Upgrade the geometric mask with the open-source multiclass
            // skin model (Apache-2.0, self-hosted) — one async run per
            // document; the procedural mask already covers the interim.
            void (async () => {
              try {
                const { segmentSkinCrop } = await import('../lib/face/skinSeg');
                const skin = await segmentSkinCrop(bitmap, state, width, height);
                if (cancelled || !skin || faceDataRef.current !== face) return;
                rendererRef.current?.uploadSkinMask(refineSkinMask(skin, face));
                rendererRef.current?.requestRender();
              } catch {
                // Model unavailable (offline first visit, load failure):
                // keep the procedural mask.
              }
            })();
          } else {
            r.clearSkinMask();
            r.clearDetailMask();
            r.clearMakeupMask();
            r.updateWarpField(null);
          }
          r.requestRender();
        } catch (e) {
          if (!cancelled) {
            console.error('[retouch] face detection failed', e);
            setFaceDetected('error');
          }
        }
      })();
    }, DETECT_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [bitmap, width, height, geometryVersion, faceModel, faceRetry, setFaceDetected]);

  // Slider-driven warp-field refresh (uniform rebuild only — no re-detection).
  useEffect(() => {
    const face = faceDataRef.current;
    if (!face) return;
    rendererRef.current?.updateWarpField(buildWarpParams(face, retouch));
  }, [retouch]);
}
