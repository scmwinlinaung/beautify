import { useEffect, useState } from 'react';
import { useStore } from '../../state/store';
import { FILTER_PRESETS, type FilterRecipe } from '../../lib/filters';
import { rendererRef } from '../../hooks/useEditorRenderer';
import { DEFAULT_EDIT_STATE } from '../../state/types';
import { centerSquareRect } from '../../lib/image/crop';
import { Slider } from '../editor/Slider';
import { hScroll } from '../../lib/hScroll';

export function FiltersTool() {
  const bitmap = useStore((s) => s.bitmap);
  const width = useStore((s) => s.width);
  const height = useStore((s) => s.height);
  const filter = useStore((s) => s.state.filter);
  const beginEdit = useStore((s) => s.beginEdit);
  const endEdit = useStore((s) => s.endEdit);
  const setEditDirect = useStore((s) => s.setEditDirect);
  const applyEdit = useStore((s) => s.applyEdit);

  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  // Generate filter thumbnails once per photo via the same renderer pipeline.
  useEffect(() => {
    const r = rendererRef.current;
    if (!r || !bitmap) return;
    let cancelled = false;
    // Let the source upload effect land first.
    const t = setTimeout(() => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      const crop = centerSquareRect(width, height);
      for (const preset of FILTER_PRESETS) {
        const canvas = r.renderToCanvas(
          {
            state: { ...DEFAULT_EDIT_STATE, crop },
            filterRecipe: preset,
            effectRecipe: null,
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

  const pick = (recipe: FilterRecipe | null) => {
    applyEdit((st) => ({ ...st, filter: { id: recipe?.id ?? null, intensity: 100 } }));
  };

  return (
    <div className="filters-tool">
      <div className="filters-tool__strip" ref={hScroll}>
        <button className="filters-tool__item" onClick={() => pick(null)}>
          <span className="filters-tool__thumb filters-tool__thumb--none">None</span>
          <span className="filters-tool__name">None</span>
        </button>
        {FILTER_PRESETS.map((p) => (
          <button
            key={p.id}
            className={`filters-tool__item${filter.id === p.id ? ' is-active' : ''}`}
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
      {filter.id && (
        <Slider
          label="Intensity"
          value={filter.intensity}
          min={0}
          max={100}
          onChange={(v) =>
            setEditDirect((st) => ({ ...st, filter: { ...st.filter, intensity: v } }))
          }
          onGestureStart={beginEdit}
          onGestureEnd={endEdit}
        />
      )}
    </div>
  );
}
