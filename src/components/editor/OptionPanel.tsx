import { useStore } from '../../state/store';
import type { ToolId } from '../../state/types';
import { AdjustTool } from '../tools/AdjustTool';
import { FiltersTool } from '../tools/FiltersTool';
import { EffectsTool } from '../tools/EffectsTool';
import { CropTool } from '../tools/CropTool';
import { RetouchTool } from '../tools/RetouchTool';
import { CutoutTool } from '../tools/CutoutTool';

function panelFor(tool: ToolId) {
  switch (tool) {
    case 'adjust':
      return <AdjustTool />;
    case 'filters':
      return <FiltersTool />;
    case 'effects':
      return <EffectsTool />;
    case 'crop':
      return <CropTool />;
    case 'retouch':
      return <RetouchTool />;
    case 'cutout':
      return <CutoutTool />;
    default:
      return null;
  }
}

export function OptionPanel() {
  const activeTool = useStore((s) => s.activeTool);
  if (!activeTool) return null;
  return <div className="option-panel">{panelFor(activeTool)}</div>;
}
