import { useStore } from '../../state/store';
import { Slider } from '../editor/Slider';
import type { RetouchState } from '../../state/types';

export function RetouchTool() {
  const faceModel = useStore((s) => s.faceModel);
  const setFaceModel = useStore((s) => s.setFaceModel);
  const faceDetected = useStore((s) => s.faceDetected);
  const retouch = useStore((s) => s.state.retouch);
  const setEditDirect = useStore((s) => s.setEditDirect);
  const beginEdit = useStore((s) => s.beginEdit);
  const endEdit = useStore((s) => s.endEdit);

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

  if (!hasFace) {
    return (
      <div className="retouch-status">
        <span>No face detected in this crop — face tools are off.</span>
      </div>
    );
  }

  return (
    <div className="retouch-tool">
      <Slider
        label="Smoothing"
        min={0}
        max={100}
        value={retouch.smoothing}
        onChange={setRetouch('smoothing')}
        onGestureStart={beginEdit}
        onGestureEnd={endEdit}
      />
      <Slider
        label="Face brightness"
        min={0}
        max={100}
        value={retouch.faceBrightness}
        onChange={setRetouch('faceBrightness')}
        onGestureStart={beginEdit}
        onGestureEnd={endEdit}
      />
      <Slider
        label="Slim"
        min={0}
        max={100}
        value={retouch.slim}
        onChange={setRetouch('slim')}
        onGestureStart={beginEdit}
        onGestureEnd={endEdit}
      />
      <Slider
        label="Eye size"
        min={0}
        max={100}
        value={retouch.eyeSize}
        onChange={setRetouch('eyeSize')}
        onGestureStart={beginEdit}
        onGestureEnd={endEdit}
      />
    </div>
  );
}
