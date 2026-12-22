import { useStore } from '../../state/store';
import { hapticTap } from '../../lib/haptics';
import { Icon } from '../common/Icon';
import { clampCropRect, fitAspectCrop, rotateCropRect } from '../../lib/image/crop';
import { DEFAULT_EDIT_STATE, type Rotation } from '../../state/types';
import { hScroll } from '../../lib/hScroll';

const ASPECTS: { label: string; v: number | null }[] = [
  { label: 'Free', v: null },
  { label: '1:1', v: 1 },
  { label: '4:5', v: 4 / 5 },
  { label: '3:4', v: 3 / 4 },
  { label: '16:9', v: 16 / 9 },
  { label: '9:16', v: 9 / 16 },
];

export function CropTool() {
  const width = useStore((s) => s.width);
  const height = useStore((s) => s.height);
  const applyEdit = useStore((s) => s.applyEdit);
  const bumpGeometry = useStore((s) => s.bumpGeometry);
  const closeTool = useStore((s) => s.closeTool);

  const rotate = (dir: 1 | -1) => {
    applyEdit((st) => {
      const rotation = ((((st.rotation + dir * 90) % 360) + 360) % 360) as Rotation;
      return { ...st, rotation, crop: rotateCropRect(st.crop, st.rotation, rotation) };
    });
    bumpGeometry();
    hapticTap();
  };

  const flip = (axis: 'flipH' | 'flipV') => {
    applyEdit((st) => ({ ...st, [axis]: !st[axis] }));
    bumpGeometry();
    hapticTap();
  };

  const setAspect = (v: number | null) => {
    hapticTap();
    applyEdit((st) =>
      v === null
        ? { ...st, crop: clampCropRect({ x: 0, y: 0, w: 1, h: 1 }) }
        : { ...st, crop: fitAspectCrop(st.crop, v, width, height, st.rotation) },
    );
    bumpGeometry();
  };

  const reset = () => {
    hapticTap();
    applyEdit((st) => ({
      ...st,
      crop: { ...DEFAULT_EDIT_STATE.crop },
      rotation: 0,
      flipH: false,
      flipV: false,
    }));
    bumpGeometry();
  };

  const done = () => {
    hapticTap();
    bumpGeometry();
    closeTool();
  };

  return (
    <div className="crop-tool">
      <div className="crop-tool__aspects" ref={hScroll}>
        {ASPECTS.map((a) => (
          <button key={a.label} className="chip" onClick={() => setAspect(a.v)}>
            {a.label}
          </button>
        ))}
      </div>
      <div className="crop-tool__actions">
        <button className="crop-tool__action" onClick={() => rotate(-1)}>
          <Icon name="undo" size={16} />
          <span>Rotate L</span>
        </button>
        <button className="crop-tool__action" onClick={() => rotate(1)}>
          <Icon name="redo" size={16} />
          <span>Rotate R</span>
        </button>
        <button className="crop-tool__action" onClick={() => flip('flipH')}>
          <span className="crop-tool__flip crop-tool__flip--h" />
          <span>Flip H</span>
        </button>
        <button className="crop-tool__action" onClick={() => flip('flipV')}>
          <span className="crop-tool__flip crop-tool__flip--v" />
          <span>Flip V</span>
        </button>
        <button className="crop-tool__action" onClick={reset}>
          <span>Reset</span>
        </button>
        <button className="crop-tool__done" onClick={done}>
          Done
        </button>
      </div>
    </div>
  );
}
