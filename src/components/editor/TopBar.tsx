import { useStore } from '../../state/store';
import { hapticTap } from '../../lib/haptics';
import { Icon } from '../common/Icon';

export function TopBar() {
  const closeDocument = useStore((s) => s.closeDocument);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const compareHold = useStore((s) => s.compareHold);
  const setCompareHold = useStore((s) => s.setCompareHold);
  const setExportOpen = useStore((s) => s.setExportOpen);

  return (
    <header className="topbar">
      <button
        className="icon-btn"
        aria-label="Close editor"
        title="Close"
        onClick={() => {
          hapticTap();
          closeDocument();
        }}
      >
        <Icon name="close" />
      </button>
      <div className="topbar__spacer" />
      <button
        className="icon-btn"
        aria-label="Undo"
        title="Undo"
        disabled={!canUndo}
        onClick={undo}
      >
        <Icon name="undo" />
      </button>
      <button
        className="icon-btn"
        aria-label="Redo"
        title="Redo"
        disabled={!canRedo}
        onClick={redo}
      >
        <Icon name="redo" />
      </button>
      <button
        className={`icon-btn${compareHold ? ' is-active' : ''}`}
        aria-label="Press and hold to compare with original"
        title="Hold to compare with original"
        onPointerDown={() => setCompareHold(true)}
        onPointerUp={() => setCompareHold(false)}
        onPointerCancel={() => setCompareHold(false)}
        onPointerLeave={() => setCompareHold(false)}
      >
        <Icon name="compare" />
      </button>
      <button
        className="icon-btn topbar__save"
        aria-label="Save"
        title="Save photo"
        onClick={() => {
          hapticTap();
          setExportOpen(true);
        }}
      >
        <Icon name="save" />
      </button>
    </header>
  );
}
