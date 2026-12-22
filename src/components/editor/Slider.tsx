import { useRef } from 'react';
import { hapticTick } from '../../lib/haptics';

interface SliderProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  /** Value shown when the label is tapped (0 for all our sliders). */
  resetTo?: number;
  onChange(value: number): void;
  onGestureStart(): void;
  onGestureEnd(): void;
}

const DETENT = 25;

export function Slider({
  label,
  value,
  min = -100,
  max = 100,
  resetTo = 0,
  onChange,
  onGestureStart,
  onGestureEnd,
}: SliderProps) {
  const dragging = useRef(false);
  const lastDetent = useRef(0);

  const onPointerDown = () => {
    if (dragging.current) return;
    dragging.current = true;
    lastDetent.current = Math.round(value / DETENT);
    onGestureStart();
  };

  const onPointerUp = () => {
    if (!dragging.current) return;
    dragging.current = false;
    onGestureEnd();
  };

  return (
    <div className="slider">
      <div className="slider__head">
        <button
          className="slider__label"
          onClick={() => {
            if (value !== resetTo) {
              onGestureStart();
              onChange(resetTo);
              onGestureEnd();
            }
          }}
        >
          {label}
        </button>
        <span className="slider__value">{Math.round(value)}</span>
      </div>
      <input
        type="range"
        className="slider__input"
        min={min}
        max={max}
        step={1}
        value={value}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onChange={(e) => {
          const v = Number(e.target.value);
          const detent = Math.round(v / DETENT);
          if (detent !== lastDetent.current) {
            lastDetent.current = detent;
            hapticTick();
          }
          onChange(v);
        }}
      />
    </div>
  );
}
