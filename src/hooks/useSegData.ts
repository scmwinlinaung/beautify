import { useEffect } from 'react';
import { useStore } from '../state/store';
import { rendererRef } from './useEditorRenderer';
import type { RawSegMask } from '../lib/seg/segmenter';

const SEGMENT_DEBOUNCE_MS = 300;

/** Latest raw segmentation mask, cached so feather changes skip re-segmentation. */
const rawMaskRef: { current: RawSegMask | null } = { current: null };

function applyMask(raw: RawSegMask | null) {
  const r = rendererRef.current;
  if (!r) return;
  if (!raw) {
    r.clearSegMask();
    return;
  }
  // Dynamic keeps maskPost in the lazy chunk with the segmenter.
  void import('../lib/seg/maskPost').then(({ postProcessMask }) => {
    const { state } = useStore.getState();
    const post = postProcessMask(raw, state.cutout.feather / 100);
    rendererRef.current?.uploadSegMask(post.data, post.w, post.h);
  });
}

/**
 * Owns the cutout pipeline lifecycle:
 *  - lazy-loads the segmenter when the cutout tool first opens (or cutout is on)
 *  - re-segments (debounced) on every geometry change / new document
 *  - re-posts the cached raw mask when the feather slider moves
 */
export function useSegData() {
  const activeTool = useStore((s) => s.activeTool);
  const segModel = useStore((s) => s.segModel);
  const setSegModel = useStore((s) => s.setSegModel);
  const setSubjectDetected = useStore((s) => s.setSubjectDetected);
  const bitmap = useStore((s) => s.bitmap);
  const width = useStore((s) => s.width);
  const height = useStore((s) => s.height);
  const geometryVersion = useStore((s) => s.geometryVersion);
  const cutoutEnabled = useStore((s) => s.state.cutout.enabled);
  const feather = useStore((s) => s.state.cutout.feather);

  const needed = activeTool === 'cutout' || cutoutEnabled;

  // Load the model on first need.
  useEffect(() => {
    if (!needed || segModel !== 'idle') return;
    setSegModel('loading');
    void import('../lib/seg/segmenter')
      .then(({ loadSegmenter }) => loadSegmenter())
      .then(() => setSegModel('ready'))
      .catch(() => setSegModel('error'));
  }, [needed, segModel, setSegModel]);

  // Re-segment whenever the document or geometry changes.
  useEffect(() => {
    rawMaskRef.current = null;
    if (segModel !== 'ready' || !needed || !bitmap || !width || !height) {
      setSubjectDetected(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const { state } = useStore.getState();
          const { segmentCrop } = await import('../lib/seg/segmenter');
          const raw = await segmentCrop(bitmap, state, width, height);
          if (cancelled) return;
          // No real subject if the mask never crosses 0.5 anywhere.
          const hasSubject = raw !== null && raw.data.some((v) => v > 0.5);
          rawMaskRef.current = hasSubject ? raw : null;
          setSubjectDetected(hasSubject);
          applyMask(rawMaskRef.current);
          rendererRef.current?.requestRender();
        } catch {
          if (!cancelled) setSubjectDetected(false);
        }
      })();
    }, SEGMENT_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [bitmap, width, height, geometryVersion, segModel, needed, setSubjectDetected]);

  // Feather moves: re-post from the cached raw mask (no re-segmentation).
  useEffect(() => {
    if (rawMaskRef.current) applyMask(rawMaskRef.current);
  }, [feather]);
}
