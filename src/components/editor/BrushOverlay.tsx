import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { useStore } from '../../state/store';
import type { BrushStroke } from '../../state/types';
import { PAINT_COLORS } from '../../lib/params';
import { getLiveCanvases, scheduleUpload } from '../../lib/brush/brushCanvases';
import {
  cropUvToT,
  decimate,
  displayUvToCropUv,
  stampRange,
  type SpacingState,
} from '../../lib/brush/strokes';

/**
 * Full-canvas painting surface for the manual brush — mounted only while the
 * retouch panel's Brush tab is open. As a sibling of the <canvas> it also
 * swallows pointer events, so long-press compare stays off while painting.
 */
export function BrushOverlay() {
  const ref = useRef<HTMLDivElement>(null);
  const stroke = useRef<BrushStroke | null>(null);
  const spacing = useRef<SpacingState>({ remaining: 0 });

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = useStore.getState();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = ref.current;
    const live = getLiveCanvases();
    if (!el || !live) return;
    const box = el.getBoundingClientRect();
    const display: [number, number] = [
      (e.clientX - box.left) / box.width,
      (e.clientY - box.top) / box.height,
    ];
    const t = cropUvToT(
      displayUvToCropUv(display, s.state.rotation, s.state.flipH, s.state.flipV),
      s.state.crop,
    );
    stroke.current = {
      type: s.brushType,
      color: s.brushType === 'paint' ? PAINT_COLORS[s.brushColor % PAINT_COLORS.length] : undefined,
      size: s.brushSize,
      strength: s.brushStrength,
      points: [t],
    };
    spacing.current = { remaining: 0 };
    el.setPointerCapture(e.pointerId);
    s.beginEdit();
    stampRange(live, stroke.current, 0, 1, spacing.current, live.grid, s.state.crop, s.state.rotation, s.state.flipH, s.state.flipV);
    scheduleUpload(s.brushType === 'smooth' || s.brushType === 'blur');
    e.preventDefault();
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = stroke.current;
    const el = ref.current;
    if (!s || !el) return;
    const live = getLiveCanvases();
    if (!live) return;
    const box = el.getBoundingClientRect();
    const display: [number, number] = [
      (e.clientX - box.left) / box.width,
      (e.clientY - box.top) / box.height,
    ];
    const st = useStore.getState();
    // Coalesced point events can batch several samples into one move —
    // getCoalescedEvents keeps fast strokes smooth.
    const events =
      typeof e.nativeEvent.getCoalescedEvents === 'function'
        ? e.nativeEvent.getCoalescedEvents()
        : [];
    const samples: [number, number][] =
      events.length > 0
        ? events.map((ev) => {
            const cx = ev.clientX - box.left;
            const cy = ev.clientY - box.top;
            return [cx / box.width, cy / box.height];
          })
        : [display];
    const prevLen = s.points.length;
    for (const [dx, dy] of samples) {
      const tt = cropUvToT(
        displayUvToCropUv([dx, dy], st.state.rotation, st.state.flipH, st.state.flipV),
        st.state.crop,
      );
      s.points.push(tt);
    }
    s.points = decimate(s.points, stampMinDist(s.size, live.grid.w));
    const newLen = s.points.length;
    if (newLen > prevLen) {
      // From the previous endpoint so the joining segment is walked too.
      stampRange(live, s, Math.max(0, prevLen - 1), newLen, spacing.current, live.grid, st.state.crop, st.state.rotation, st.state.flipH, st.state.flipV);
      scheduleUpload(s.type === 'smooth' || s.type === 'blur');
    }
    e.preventDefault();
  };

  const end = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = stroke.current;
    if (!s) return;
    stroke.current = null;
    const el = ref.current;
    if (el?.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    const st = useStore.getState();
    // One history entry: the enclosing beginEdit/endEdit window sees the
    // stroke append as the change. The commit hook re-rasterizes canonically.
    st.setEditDirect((edit) => ({
      ...edit,
      brush: { strokes: [...edit.brush.strokes, s] },
    }));
    st.endEdit();
  };

  return (
    <div
      ref={ref}
      className="brush-overlay"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
    />
  );
}

/** Min distance between stored points (uv units) — bounds stroke memory. */
function stampMinDist(sizeFrac: number, gridW: number): number {
  return (sizeFrac * gridW) / 4 / gridW;
}
