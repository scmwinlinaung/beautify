import { useStore } from '../../state/store';
import { hapticTap } from '../../lib/haptics';
import { Icon, type IconName } from '../common/Icon';
import type { ToolId } from '../../state/types';

const TOOLS: { id: ToolId; label: string; icon: IconName }[] = [
  { id: 'adjust', label: 'Adjust', icon: 'adjust' },
  { id: 'filters', label: 'Filters', icon: 'filters' },
  { id: 'effects', label: 'Effects', icon: 'effects' },
  { id: 'crop', label: 'Crop', icon: 'crop' },
  { id: 'retouch', label: 'Retouch', icon: 'retouch' },
  { id: 'cutout', label: 'Cutout', icon: 'cutout' },
];

export function ToolDock() {
  const activeTool = useStore((s) => s.activeTool);
  const openTool = useStore((s) => s.openTool);
  const closeTool = useStore((s) => s.closeTool);

  return (
    <nav className="tool-dock">
      {TOOLS.map((t) => {
        const active = activeTool === t.id;
        return (
          <button
            key={t.id}
            className={`tool-dock__btn${active ? ' is-active' : ''}`}
            onClick={() => {
              hapticTap();
              if (active) closeTool();
              else openTool(t.id);
            }}
          >
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
