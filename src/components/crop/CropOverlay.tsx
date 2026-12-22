import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { CropRect } from '../../state/types';

interface CropOverlayProps {
  /** Display-space rect (projected through rotation/flips). */
  rect: CropRect;
  onChange(rect: CropRect): void;
  onGestureStart(): void;
  onGestureEnd(): void;
}

type HandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'move';

const MIN = 0.12;

export function CropOverlay({ rect, onChange, onGestureStart, onGestureEnd }: CropOverlayProps) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    mode: HandleId;
    startX: number;
    startY: number;
    start: CropRect;
  } | null>(null);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const mode = ((e.target as HTMLElement).dataset.handle ?? 'move') as HandleId;
    drag.current = { mode, startX: e.clientX, startY: e.clientY, start: rect };
    ref.current?.setPointerCapture(e.pointerId);
    onGestureStart();
    e.preventDefault();
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = ref.current;
    if (!d || !el) return;
    const box = el.getBoundingClientRect();
    const dx = (e.clientX - d.startX) / box.width;
    const dy = (e.clientY - d.startY) / box.height;
    const s = d.start;

    if (d.mode === 'move') {
      onChange({
        ...s,
        x: Math.min(1 - s.w, Math.max(0, s.x + dx)),
        y: Math.min(1 - s.h, Math.max(0, s.y + dy)),
      });
      return;
    }

    let { x, y, w, h } = s;
    if (d.mode.includes('w')) {
      const left = Math.min(s.x + s.w - MIN, Math.max(0, s.x + dx));
      w = s.x + s.w - left;
      x = left;
    }
    if (d.mode.includes('e')) {
      w = Math.min(1 - s.x, Math.max(MIN, s.x + s.w + dx) - s.x);
    }
    if (d.mode.includes('n')) {
      const top = Math.min(s.y + s.h - MIN, Math.max(0, s.y + dy));
      h = s.y + s.h - top;
      y = top;
    }
    if (d.mode.includes('s')) {
      h = Math.min(1 - s.y, Math.max(MIN, s.y + s.h + dy) - s.y);
    }
    onChange({ x, y, w, h });
  };

  const end = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current = null;
    ref.current?.releasePointerCapture(e.pointerId);
    onGestureEnd();
  };

  const pct = (v: number) => `${v * 100}%`;

  return (
    <div ref={ref} className="crop-overlay" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={end} onPointerCancel={end}>
      <div
        className="crop-overlay__rect"
        style={{ left: pct(rect.x), top: pct(rect.y), width: pct(rect.w), height: pct(rect.h) }}
      >
        <span className="crop-overlay__line crop-overlay__line--h1" />
        <span className="crop-overlay__line crop-overlay__line--h2" />
        <span className="crop-overlay__line crop-overlay__line--v1" />
        <span className="crop-overlay__line crop-overlay__line--v2" />
        {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const).map((id) => (
          <span key={id} data-handle={id} className={`crop-overlay__handle crop-overlay__handle--${id}`} />
        ))}
      </div>
    </div>
  );
}
