import { useEffect, type RefObject } from 'react';
import { Renderer } from '../lib/gl/renderer';
import { getFilterRecipe } from '../lib/filters';
import { getEffectRecipe } from '../lib/effects';
import { getBackground } from '../lib/backgrounds';
import { cropPixelDims } from '../lib/params';
import { FULL_FRAME } from '../lib/image/crop';
import { useStore } from '../state/store';

/**
 * Single-canvas app — the Renderer instance lives in a module ref so tools
 * (export, mask upload, face data) can reach it without prop drilling.
 */
export const rendererRef: { current: Renderer | null } = { current: null };

const CANVAS_PAD = 12;

export function useEditorRenderer(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  containerRef: RefObject<HTMLDivElement | null>,
) {
  const bitmap = useStore((s) => s.bitmap);
  const state = useStore((s) => s.state);
  const width = useStore((s) => s.width);
  const height = useStore((s) => s.height);
  const setGlFailed = useStore((s) => s.setGlFailed);
  const setGlError = useStore((s) => s.setGlError);
  // While cropping, the canvas shows the full frame with the rect as overlay.
  const cropping = useStore((s) => s.activeTool === 'crop');
  // Any live gesture (slider drag, crop move) drops to half-res rendering.
  const gestureDepth = useStore((s) => s.gestureDepth);

  useEffect(() => {
    rendererRef.current?.setInteractive(gestureDepth > 0);
  }, [gestureDepth]);

  // Create / dispose the renderer once per canvas mount.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let r: Renderer;
    try {
      r = new Renderer(canvas);
    } catch (e) {
      setGlFailed(true);
      setGlError(e instanceof Error ? e.message : String(e));
      return;
    }
    rendererRef.current = r;
    return () => {
      r.dispose();
      rendererRef.current = null;
    };
  }, [canvasRef, setGlFailed, setGlError]);

  // Push the decoded source.
  useEffect(() => {
    if (bitmap && rendererRef.current) rendererRef.current.setSource(bitmap);
  }, [bitmap]);

  // Push render input (edit state + resolved presets).
  useEffect(() => {
    const renderState = cropping ? { ...state, crop: { ...FULL_FRAME } } : state;
    rendererRef.current?.setRenderInput({
      state: renderState,
      filterRecipe: getFilterRecipe(state.filter.id),
      effectRecipe: getEffectRecipe(state.effects.id),
      background: getBackground(state.cutout.backgroundId),
    });
  }, [state, cropping]);

  // Size the canvas to the crop aspect, letterboxed in the container.
  useEffect(() => {
    const container = containerRef.current;
    const r = rendererRef.current;
    const canvas = canvasRef.current;
    if (!container || !r || !canvas || !width || !height) return;

    const fit = () => {
      const effState = cropping ? { ...state, crop: { ...FULL_FRAME } } : state;
      const dims = cropPixelDims(effState, width, height);
      const availW = container.clientWidth - CANVAS_PAD * 2;
      const availH = container.clientHeight - CANVAS_PAD * 2;
      if (availW <= 0 || availH <= 0) return;
      const scale = Math.min(availW / dims.w, availH / dims.h);
      const cssW = Math.max(1, Math.round(dims.w * scale));
      const cssH = Math.max(1, Math.round(dims.h * scale));
      const frame = canvas.parentElement;
      if (frame) {
        frame.style.width = `${cssW}px`;
        frame.style.height = `${cssH}px`;
      }
      r.setCanvasSize(cssW, cssH);
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(container);
    return () => ro.disconnect();
  }, [canvasRef, containerRef, width, height, state, cropping]);
}
