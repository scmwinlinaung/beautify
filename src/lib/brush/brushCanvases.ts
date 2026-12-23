import { useStore } from '../../state/store';
import { rendererRef } from '../../hooks/useEditorRenderer';
import { cropPixelDims } from '../params';
import {
  brushGrid,
  rasterizeStrokes,
  strokesNeedBlur,
} from './strokes';

/**
 * Canonical live brush-mask canvases. The commit hook rasterizes the stroke
 * list into these and uploads them; while a finger is down the overlay stamps
 * into the same canvases and schedules rAF-coalesced re-uploads, so what the
 * user sees under their finger is exactly what will be rasterized on commit.
 */
let effectsCanvas: HTMLCanvasElement | null = null;
let paintCanvas: HTMLCanvasElement | null = null;
let scheduled = false;

function displayAspect(): number {
  const { state, width, height } = useStore.getState();
  if (!width || !height) return 1;
  const dims = cropPixelDims(state, width, height);
  return dims.w / dims.h;
}

function blankCanvases(grid: { w: number; h: number }): void {
  effectsCanvas = document.createElement('canvas');
  effectsCanvas.width = grid.w;
  effectsCanvas.height = grid.h;
  paintCanvas = document.createElement('canvas');
  paintCanvas.width = grid.w;
  paintCanvas.height = grid.h;
}

/** Live canvases at the current grid — creating (or re-rasterizing) only when
 *  the grid changed; the commit hook keeps them canonical otherwise. Blank
 *  canvases when nothing is committed yet, so the first stroke can paint. */
export function getLiveCanvases(): {
  effects: CanvasRenderingContext2D;
  paint: CanvasRenderingContext2D;
  grid: { w: number; h: number };
} | null {
  const { width, height, state } = useStore.getState();
  if (!width || !height) return null;
  const grid = brushGrid(displayAspect());
  if (
    !effectsCanvas ||
    !paintCanvas ||
    effectsCanvas.width !== grid.w ||
    effectsCanvas.height !== grid.h
  ) {
    if (state.brush.strokes.length === 0) {
      blankCanvases(grid);
    } else {
      rasterizeCanonical(grid);
    }
  }
  return {
    effects: effectsCanvas!.getContext('2d')!,
    paint: paintCanvas!.getContext('2d')!,
    grid,
  };
}

/** Re-rasterizes the committed stroke list into the live canvases + uploads. */
export function rasterizeCanonical(grid?: { w: number; h: number }) {
  const r = rendererRef.current;
  if (!r) return;
  const { state } = useStore.getState();
  const strokes = state.brush.strokes;
  const g = grid ?? brushGrid(displayAspect());
  if (strokes.length === 0) {
    effectsCanvas = null;
    paintCanvas = null;
    r.clearBrushMasks();
    return;
  }
  const { effects, paint } = rasterizeStrokes(
    strokes,
    g,
    state.crop,
    state.rotation,
    state.flipH,
    state.flipV,
  );
  effectsCanvas = effects;
  paintCanvas = paint;
  r.setBrushMasks(effects, paint, strokesNeedBlur(strokes));
}

/** rAF-coalesced upload of the (mutated) live canvases mid-stroke. */
export function scheduleUpload(activeNeedsBlur: boolean) {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    const r = rendererRef.current;
    if (!r || !effectsCanvas || !paintCanvas) return;
    r.setBrushMasks(
      effectsCanvas,
      paintCanvas,
      activeNeedsBlur || strokesNeedBlur(useStore.getState().state.brush.strokes),
    );
  });
}
