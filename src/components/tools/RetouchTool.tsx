import { useState } from 'react';
import { useStore } from '../../state/store';
import { Slider } from '../editor/Slider';
import {
  AUTO_ENHANCE,
  NEUTRAL_RETOUCH,
  type BrushType,
  type RetouchState,
} from '../../state/types';
import type { RetouchTab } from '../../state/uiSlice';
import { LIP_COLORS, BLUSH_COLORS, PAINT_COLORS } from '../../lib/params';
import { hapticTick } from '../../lib/haptics';

const TABS: { id: RetouchTab; label: string }[] = [
  { id: 'face', label: 'Face' },
  { id: 'details', label: 'Details' },
  { id: 'skin', label: 'Skin' },
  { id: 'makeup', label: 'Makeup' },
  { id: 'brush', label: 'Brush' },
];

const BRUSH_TYPES: { id: BrushType; label: string }[] = [
  { id: 'smooth', label: 'Smooth' },
  { id: 'whiten', label: 'Whiten' },
  { id: 'paint', label: 'Paint' },
  { id: 'blur', label: 'Blur' },
  { id: 'erase', label: 'Eraser' },
];

const SLIDERS: Partial<Record<RetouchTab, { key: keyof RetouchState; label: string; min?: number }[]>> = {
  face: [
    { key: 'slim', label: 'Slim' },
    { key: 'jaw', label: 'Jaw' },
    { key: 'cheek', label: 'Cheekbones' },
    { key: 'chin', label: 'Double chin' },
    { key: 'forehead', label: 'Forehead' },
    { key: 'nose', label: 'Nose width' },
    { key: 'mouthWidth', label: 'Mouth width' },
    { key: 'smile', label: 'Smile' },
    { key: 'eyeDist', label: 'Eye distance' },
    { key: 'eyeTilt', label: 'Eye tilt' },
  ],
  details: [
    { key: 'eyeSize', label: 'Eye size' },
    { key: 'eyeBright', label: 'Eye bright' },
    { key: 'teeth', label: 'Teeth whiten' },
    { key: 'darkCircle', label: 'Dark circles' },
  ],
  skin: [
    { key: 'smoothing', label: 'Smoothing' },
    { key: 'faceBrightness', label: 'Face brightness' },
    { key: 'skinTone', label: 'Skin tone', min: -100 },
    { key: 'matte', label: 'Matte' },
  ],
};

const css = ([r, g, b]: [number, number, number]) =>
  `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;

export function RetouchTool() {
  const faceModel = useStore((s) => s.faceModel);
  const setFaceModel = useStore((s) => s.setFaceModel);
  const faceDetected = useStore((s) => s.faceDetected);
  const retryFaceDetection = useStore((s) => s.retryFaceDetection);
  const retouch = useStore((s) => s.state.retouch);
  const strokeCount = useStore((s) => s.state.brush.strokes.length);
  const tab = useStore((s) => s.retouchTab);
  const setTab = useStore((s) => s.setRetouchTab);
  const brushType = useStore((s) => s.brushType);
  const setBrushType = useStore((s) => s.setBrushType);
  const brushSize = useStore((s) => s.brushSize);
  const setBrushSize = useStore((s) => s.setBrushSize);
  const brushStrength = useStore((s) => s.brushStrength);
  const setBrushStrength = useStore((s) => s.setBrushStrength);
  const brushColor = useStore((s) => s.brushColor);
  const setBrushColor = useStore((s) => s.setBrushColor);
  const setEditDirect = useStore((s) => s.setEditDirect);
  const applyEdit = useStore((s) => s.applyEdit);
  const beginEdit = useStore((s) => s.beginEdit);
  const endEdit = useStore((s) => s.endEdit);
  const [selfTest, setSelfTest] = useState<
    { state: 'running' } | { state: 'pass' | 'fail'; message: string } | null
  >(null);

  const hasFace = faceDetected === true;
  const loading = faceModel === 'idle' || faceModel === 'loading';

  const setRetouch = (key: keyof RetouchState) => (v: number) =>
    setEditDirect((st) => ({ ...st, retouch: { ...st.retouch, [key]: v } }));

  // Brush works without a detected face — face-status screens only gate the
  // slider tabs.
  if (tab !== 'brush') {
    if (loading) {
      return (
        <div className="retouch-status">
          <span className="retouch-status__spinner" />
          <span>Preparing face tools… (first time only)</span>
        </div>
      );
    }

    if (faceModel === 'error') {
      return (
        <div className="retouch-status">
          <span>Couldn’t load the face model.</span>
          <button
            className="retouch-status__retry"
            onClick={() => {
              setFaceModel('loading');
              void import('../../lib/face/faceLandmarker').then(({ loadFaceLandmarker }) =>
                loadFaceLandmarker()
                  .then(() => setFaceModel('ready'))
                  .catch(() => setFaceModel('error')),
              );
            }}
          >
            Retry
          </button>
        </div>
      );
    }

    if (faceDetected === 'error') {
      return (
        <div className="retouch-status">
          <span>Face check failed on this device.</span>
          <button className="retouch-status__retry" onClick={retryFaceDetection}>
            Retry
          </button>
        </div>
      );
    }

    if (faceDetected === null) {
      return (
        <div className="retouch-status">
          <span className="retouch-status__spinner" />
          <span>Looking for a face…</span>
        </div>
      );
    }

    if (!hasFace) {
      return (
        <div className="retouch-status retouch-status--stacked">
          <span>
            No face detected — try a photo where the face is upright and fills
            more of the frame.
          </span>
          {selfTest === null ? (
            <button
              className="retouch-status__retry"
              onClick={() => {
                setSelfTest({ state: 'running' });
                void import('../../lib/face/landmarks')
                  .then(({ runFaceSelfTest }) => runFaceSelfTest())
                  .then((r) =>
                    setSelfTest({
                      state: r.ok ? 'pass' : 'fail',
                      message: r.detail,
                    }),
                  )
                  .catch((e) => {
                    console.error('[retouch] self-test failed to run', e);
                    setSelfTest({ state: 'fail', message: 'Self-test failed to run.' });
                  });
              }}
            >
              Run face self-test
            </button>
          ) : selfTest.state === 'running' ? (
            <span className="retouch-status__spinner" />
          ) : (
            <span
              className={`retouch-status__detail${
                selfTest.state === 'fail' ? ' retouch-status__detail--fail' : ''
              }`}
            >
              {selfTest.message}
            </span>
          )}
        </div>
      );
    }
  }

  const swatchRow = (
    colors: [number, number, number][],
    active: number,
    setActive: (i: number) => void,
  ) => (
    <div className="swatch-row" role="radiogroup">
      {colors.map((c, i) => (
        <button
          key={i}
          role="radio"
          aria-checked={active === i}
          aria-label={`Color ${i + 1}`}
          className={`swatch${active === i ? ' is-active' : ''}`}
          style={{ background: css(c) }}
          onClick={() => {
            hapticTick();
            setActive(i);
          }}
        />
      ))}
    </div>
  );

  const undoStroke = () =>
    applyEdit((st) => ({ ...st, brush: { strokes: st.brush.strokes.slice(0, -1) } }));
  const clearStrokes = () =>
    applyEdit((st) => ({ ...st, brush: { strokes: [] } }));

  return (
    <div className="retouch-tool">
      <div className="retouch-tool__presets">
        {tab !== 'brush' && (
          <button
            className="retouch-tool__auto"
            onClick={() => {
              hapticTick();
              applyEdit((st) => ({ ...st, retouch: { ...st.retouch, ...AUTO_ENHANCE } }));
            }}
          >
            ✨ Auto enhance
          </button>
        )}
        <button
          className="retouch-tool__reset"
          onClick={() => {
            hapticTick();
            applyEdit((st) =>
              tab === 'brush'
                ? { ...st, brush: { strokes: [] } }
                : { ...st, retouch: { ...NEUTRAL_RETOUCH } },
            );
          }}
        >
          Reset
        </button>
      </div>
      <div className="retouch-tool__tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`chip${tab === t.id ? ' is-active' : ''}`}
            onClick={() => {
              hapticTick();
              setTab(t.id);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'brush' ? (
        <>
          <div className="retouch-tool__tabs">
            {BRUSH_TYPES.map((t) => (
              <button
                key={t.id}
                className={`chip${brushType === t.id ? ' is-active' : ''}`}
                onClick={() => {
                  hapticTick();
                  setBrushType(t.id);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
          <Slider
            label="Size"
            min={2}
            max={60}
            value={Math.round(brushSize * 100)}
            onChange={(v) => setBrushSize(v / 100)}
            onGestureStart={beginEdit}
            onGestureEnd={endEdit}
          />
          <Slider
            label="Strength"
            min={5}
            max={100}
            value={Math.round(brushStrength * 100)}
            onChange={(v) => setBrushStrength(v / 100)}
            onGestureStart={beginEdit}
            onGestureEnd={endEdit}
          />
          {brushType === 'paint' &&
            swatchRow(PAINT_COLORS, brushColor, (i) => setBrushColor(i))}
          <div className="retouch-tool__presets">
            <button
              className="retouch-tool__auto"
              disabled={strokeCount === 0}
              onClick={() => {
                hapticTick();
                undoStroke();
              }}
            >
              ↩ Undo stroke
            </button>
            <button
              className="retouch-tool__reset"
              disabled={strokeCount === 0}
              onClick={() => {
                hapticTick();
                clearStrokes();
              }}
            >
              Clear
            </button>
          </div>
          <p className="retouch-tool__hint">
            Paint directly on the photo to {brushType === 'erase' ? 'erase brush marks' : `apply ${brushType}`}.
          </p>
        </>
      ) : tab === 'makeup' ? (
        <>
          <div className="retouch-tool__section">Lipstick</div>
          {swatchRow(LIP_COLORS, retouch.lipColor, setRetouch('lipColor'))}
          <Slider
            label="Lipstick"
            min={0}
            max={100}
            value={retouch.lip}
            onChange={setRetouch('lip')}
            onGestureStart={beginEdit}
            onGestureEnd={endEdit}
          />
          <div className="retouch-tool__section">Blush</div>
          {swatchRow(BLUSH_COLORS, retouch.blushColor, setRetouch('blushColor'))}
          <Slider
            label="Blush"
            min={0}
            max={100}
            value={retouch.blush}
            onChange={setRetouch('blush')}
            onGestureStart={beginEdit}
            onGestureEnd={endEdit}
          />
          <div className="retouch-tool__section">Brows</div>
          <Slider
            label="Brow darken"
            min={0}
            max={100}
            value={retouch.brow}
            onChange={setRetouch('brow')}
            onGestureStart={beginEdit}
            onGestureEnd={endEdit}
          />
        </>
      ) : (
        SLIDERS[tab]!.map((s) => (
          <Slider
            key={s.key}
            label={s.label}
            min={s.min ?? 0}
            max={100}
            value={retouch[s.key]}
            onChange={setRetouch(s.key)}
            onGestureStart={beginEdit}
            onGestureEnd={endEdit}
          />
        ))
      )}
    </div>
  );
}
