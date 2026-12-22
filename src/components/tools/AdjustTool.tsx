import { useStore } from '../../state/store';
import type { Adjustments } from '../../state/types';
import { Slider } from '../editor/Slider';

const SLIDERS: { key: keyof Adjustments; label: string }[] = [
  { key: 'brightness', label: 'Brightness' },
  { key: 'contrast', label: 'Contrast' },
  { key: 'saturation', label: 'Saturation' },
  { key: 'exposure', label: 'Exposure' },
  { key: 'temperature', label: 'Warmth' },
  { key: 'highlights', label: 'Highlights' },
  { key: 'shadows', label: 'Shadows' },
  { key: 'sharpen', label: 'Sharpen' },
  { key: 'vignette', label: 'Vignette' },
];

export function AdjustTool() {
  const adjustments = useStore((s) => s.state.adjustments);
  const beginEdit = useStore((s) => s.beginEdit);
  const endEdit = useStore((s) => s.endEdit);
  const setEditDirect = useStore((s) => s.setEditDirect);

  return (
    <div className="adjust-tool">
      {SLIDERS.map(({ key, label }) => (
        <Slider
          key={key}
          label={label}
          value={adjustments[key]}
          onChange={(v) =>
            setEditDirect((st) => ({
              ...st,
              adjustments: { ...st.adjustments, [key]: v },
            }))
          }
          onGestureStart={beginEdit}
          onGestureEnd={endEdit}
        />
      ))}
    </div>
  );
}
