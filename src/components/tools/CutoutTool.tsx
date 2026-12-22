import { useStore } from '../../state/store';
import { BACKGROUNDS } from '../../lib/backgrounds';
import { Slider } from '../editor/Slider';
import { Switch } from '../editor/Switch';
import { hapticTick } from '../../lib/haptics';

export function CutoutTool() {
  const segModel = useStore((s) => s.segModel);
  const setSegModel = useStore((s) => s.setSegModel);
  const subjectDetected = useStore((s) => s.subjectDetected);
  const cutout = useStore((s) => s.state.cutout);
  const applyEdit = useStore((s) => s.applyEdit);
  const setEditDirect = useStore((s) => s.setEditDirect);
  const beginEdit = useStore((s) => s.beginEdit);
  const endEdit = useStore((s) => s.endEdit);

  if (segModel === 'idle' || segModel === 'loading') {
    return (
      <div className="retouch-status">
        <span className="retouch-status__spinner" />
        <span>Preparing cutout… (first time only)</span>
      </div>
    );
  }

  if (segModel === 'error') {
    return (
      <div className="retouch-status">
        <span>Couldn’t load the cutout model.</span>
        <button
          className="retouch-status__retry"
          onClick={() => {
            setSegModel('loading');
            void import('../../lib/seg/segmenter').then(({ loadSegmenter }) =>
              loadSegmenter()
                .then(() => setSegModel('ready'))
                .catch(() => setSegModel('error')),
            );
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  const detecting = subjectDetected === null;
  const noSubject = subjectDetected === false;

  return (
    <div className="cutout-tool">
      <div className="cutout-tool__row">
        <span className="cutout-tool__label">Remove background</span>
        <Switch
          checked={cutout.enabled}
          onChange={(on) => {
            hapticTick();
            if (on) {
              applyEdit((st) => ({ ...st, cutout: { ...st.cutout, enabled: true } }));
            } else {
              applyEdit((st) => ({
                ...st,
                cutout: { ...st.cutout, enabled: false },
              }));
            }
          }}
        />
      </div>

      {noSubject && (
        <div className="cutout-tool__notice">No subject found in this crop.</div>
      )}

      {cutout.enabled && !noSubject && (
        <>
          {detecting && <div className="cutout-tool__notice">Detecting subject…</div>}
          <Slider
            label="Edge feather"
            min={0}
            max={100}
            value={cutout.feather}
            onChange={(v) => setEditDirect((st) => ({ ...st, cutout: { ...st.cutout, feather: v } }))}
            onGestureStart={beginEdit}
            onGestureEnd={endEdit}
          />
          <div className="cutout-tool__swatches">
            {BACKGROUNDS.map((bg) => (
              <button
                key={bg.id}
                className={`cutout-tool__swatch${cutout.backgroundId === bg.id ? ' is-active' : ''}`}
                style={{ background: bg.css }}
                aria-label={bg.name}
                title={bg.name}
                onClick={() => {
                  hapticTick();
                  applyEdit((st) => ({
                    ...st,
                    cutout: { ...st.cutout, enabled: true, backgroundId: bg.id },
                  }));
                }}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
