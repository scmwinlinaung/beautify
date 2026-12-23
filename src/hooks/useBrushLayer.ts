import { useEffect } from 'react';
import { useStore } from '../state/store';
import { rendererRef } from './useEditorRenderer';
import { rasterizeCanonical } from '../lib/brush/brushCanvases';

/**
 * Keeps the renderer's brush-mask textures in sync with the committed stroke
 * list and geometry (re-rasterizes on crop/rotate/flip so strokes stay glued
 * to image content).
 */
export function useBrushLayer() {
  const strokes = useStore((s) => s.state.brush.strokes);
  const geometryVersion = useStore((s) => s.geometryVersion);

  useEffect(() => {
    if (!rendererRef.current) return;
    rasterizeCanonical();
  }, [strokes, geometryVersion]);
}
