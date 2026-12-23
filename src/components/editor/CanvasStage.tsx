import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { useStore } from '../../state/store';
import { useEditorRenderer, rendererRef } from '../../hooks/useEditorRenderer';
import { rectTToDisplay, rectDisplayToT, clampCropRect } from '../../lib/image/crop';
import { CropOverlay } from '../crop/CropOverlay';
import { BrushOverlay } from './BrushOverlay';

const LONG_PRESS_MS = 200;

export function CanvasStage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  useEditorRenderer(canvasRef, containerRef);

  const compareHold = useStore((s) => s.compareHold);
  const setCompareHold = useStore((s) => s.setCompareHold);
  const cropping = useStore((s) => s.activeTool === 'crop');
  const brushMode = useStore(
    (s) => s.activeTool === 'retouch' && s.retouchTab === 'brush',
  );
  const state = useStore((s) => s.state);
  const beginEdit = useStore((s) => s.beginEdit);
  const endEdit = useStore((s) => s.endEdit);
  const setEditDirect = useStore((s) => s.setEditDirect);
  const bumpGeometry = useStore((s) => s.bumpGeometry);

  useEffect(() => {
    rendererRef.current?.setCompare(compareHold);
  }, [compareHold]);

  const timer = useRef(0);

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (cropping) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    timer.current = window.setTimeout(() => setCompareHold(true), LONG_PRESS_MS);
  };

  const endPress = () => {
    clearTimeout(timer.current);
    if (useStore.getState().compareHold) setCompareHold(false);
  };

  return (
    <div className="canvas-stage" ref={containerRef}>
      <div className="canvas-stage__frame">
        <canvas
          ref={canvasRef}
          className="canvas-stage__canvas"
          onPointerDown={onPointerDown}
          onPointerUp={endPress}
          onPointerCancel={endPress}
          onPointerLeave={endPress}
        />
        {cropping && (
          <CropOverlay
            rect={rectTToDisplay(state.crop, state.rotation, state.flipH, state.flipV)}
            onChange={(display) =>
              setEditDirect((st) => ({
                ...st,
                crop: clampCropRect(rectDisplayToT(display, st.rotation, st.flipH, st.flipV)),
              }))
            }
            onGestureStart={beginEdit}
            onGestureEnd={() => {
              endEdit();
              bumpGeometry();
            }}
          />
        )}
        {brushMode && <BrushOverlay />}
      </div>
    </div>
  );
}
