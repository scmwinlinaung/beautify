import { useEffect, useState } from 'react';
import { useStore } from '../../state/store';
import { EFFECT_PRESETS, type EffectRecipe } from '../../lib/effects';
import { rendererRef } from '../../hooks/useEditorRenderer';
import { DEFAULT_EDIT_STATE } from '../../state/types';
import { centerSquareRect } from '../../lib/image/crop';
import { Slider } from '../editor/Slider';
import { hScroll } from '../../lib/hScroll';

export function EffectsTool() {
  const bitmap = useStore((s) => s.bitmap);
  const width = useStore((s) => s.width);
  const height = useStore((s) => s.height);
  const effects = useStore((s) => s.state.effects);
  const beginEdit = useStore((s) => s.beginEdit);
  const endEdit = useStore((s) => s.endEdit);
  const setEditDirect = useStore((s) => s.setEditDirect);
  const applyEdit = useStore((s) => s.applyEdit);

  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  // Effect thumbnails via the same renderer pipeline (includes the bloom path).
  useEffect(() => {
    const r = rendererRef.current;
    if (!r || !bitmap) return;
    let cancelled = false;
    const t = setTimeout(() => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      const crop = centerSquareRect(width, height);
      for (const preset of EFFECT_PRESETS) {
        const canvas = r.renderToCanvas(
          {
            state: { ...DEFAULT_EDIT_STATE, crop },
            filterRecipe: null,
            effectRecipe: preset,
            background: null,
          },
          96,
          96,
        );
        next[preset.id] = canvas.toDataURL('image/jpeg', 0.8);
      }
      setThumbs(next);
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [bitmap, width, height]);

  const pick = (recipe: EffectRecipe | null) => {
    applyEdit((st) => ({ ...st, effects: { id: recipe?.id ?? null, intensity: 100 } }));
  };

  return (
    <div className="filters-tool">
      <div className="filters-tool__strip" ref={hScroll}>
        <button className="filters-tool__item" onClick={() => pick(null)}>
          <span className="filters-tool__thumb filters-tool__thumb--none">None</span>
          <span className="filters-tool__name">None</span>
        </button>
        {EFFECT_PRESETS.map((p) => (
          <button
            key={p.id}
            className={`filters-tool__item${effects.id === p.id ? ' is-active' : ''}`}
            onClick={() => pick(p)}
          >
            <span
              className="filters-tool__thumb"
              style={thumbs[p.id] ? { backgroundImage: `url(${thumbs[p.id]})` } : undefined}
            />
            <span className="filters-tool__name">{p.name}</span>
          </button>
        ))}
      </div>
      {effects.id && (
        <Slider
          label="Intensity"
          value={effects.intensity}
          min={0}
          max={100}
          onChange={(v) =>
            setEditDirect((st) => ({ ...st, effects: { ...st.effects, intensity: v } }))
          }
          onGestureStart={beginEdit}
          onGestureEnd={endEdit}
        />
      )}
    </div>
  );
}
