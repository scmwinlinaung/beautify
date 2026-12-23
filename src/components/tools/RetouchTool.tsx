import { useState } from 'react';
import { useStore } from '../../state/store';
import { Slider } from '../editor/Slider';
import type { RetouchState } from '../../state/types';
import { hapticTick } from '../../lib/haptics';

type Tab = 'face' | 'details' | 'skin';

const TABS: { id: Tab; label: string }[] = [
  { id: 'face', label: 'Face' },
  { id: 'details', label: 'Details' },
  { id: 'skin', label: 'Skin' },
];

const SLIDERS: Record<Tab, { key: keyof RetouchState; label: string }[]> = {
  face: [
    { key: 'slim', label: 'Slim' },
    { key: 'jaw', label: 'Jaw' },
    { key: 'cheek', label: 'Cheekbones' },
    { key: 'chin', label: 'Double chin' },
    { key: 'forehead', label: 'Forehead' },
    { key: 'nose', label: 'Nose width' },
    { key: 'mouthWidth', label: 'Mouth width' },
  ],
  details: [
    { key: 'eyeSize', label: 'Eye size' },
    { key: 'teeth', label: 'Teeth whiten' },
    { key: 'darkCircle', label: 'Dark circles' },
  ],
  skin: [
    { key: 'smoothing', label: 'Smoothing' },
    { key: 'faceBrightness', label: 'Face brightness' },
  ],
};

export function RetouchTool() {
  const faceModel = useStore((s) => s.faceModel);
  const setFaceModel = useStore((s) => s.setFaceModel);
  const faceDetected = useStore((s) => s.faceDetected);
  const retryFaceDetection = useStore((s) => s.retryFaceDetection);
  const retouch = useStore((s) => s.state.retouch);
  const setEditDirect = useStore((s) => s.setEditDirect);
  const beginEdit = useStore((s) => s.beginEdit);
  const endEdit = useStore((s) => s.endEdit);
  const [tab, setTab] = useState<Tab>('face');
  const [selfTest, setSelfTest] = useState<
    { state: 'running' } | { state: 'pass' | 'fail'; message: string } | null
  >(null);

  const hasFace = faceDetected === true;
  const loading = faceModel === 'idle' || faceModel === 'loading';

  const setRetouch = (key: keyof RetouchState) => (v: number) =>
    setEditDirect((st) => ({ ...st, retouch: { ...st.retouch, [key]: v } }));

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

  return (
    <div className="retouch-tool">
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
      {SLIDERS[tab].map((s) => (
        <Slider
          key={s.key}
          label={s.label}
          min={0}
          max={100}
          value={retouch[s.key]}
          onChange={setRetouch(s.key)}
          onGestureStart={beginEdit}
          onGestureEnd={endEdit}
        />
      ))}
    </div>
  );
}
