/**
 * Parametric effect presets consumed by the composite pass — grain, bloom,
 * light leak, fade. Original recipes. Intensity (0..100) lerps every field
 * toward identity like the filter recipes.
 */
export interface EffectRecipe {
  id: string;
  name: string;
  /** Static film-grain amount 0..1. */
  grain?: number;
  /** Bloom (bright-pass blur add) strength 0..1. */
  bloom?: number;
  /** Screen-blended diagonal light leak. */
  leak?: { color: [number, number, number]; dir: [number, number] };
  /** Black-lift fade 0..1. */
  fade?: number;
}

export const EFFECT_PRESETS: EffectRecipe[] = [
  { id: 'grain', name: 'Grain', grain: 0.85 },
  { id: 'glow', name: 'Glow', bloom: 0.55 },
  { id: 'dream', name: 'Dream', bloom: 0.5, fade: 0.6 },
  { id: 'ember', name: 'Ember', leak: { color: [1, 0.55, 0.25], dir: [0.8, -0.6] }, bloom: 0.2 },
  { id: 'ice', name: 'Ice', leak: { color: [0.3, 0.6, 1], dir: [-0.8, 0.6] } },
  { id: 'halo', name: 'Halo', bloom: 0.65, leak: { color: [1, 0.85, 0.7], dir: [0, -1] }, fade: 0.3 },
];

export function getEffectRecipe(id: string | null): EffectRecipe | null {
  if (!id) return null;
  return EFFECT_PRESETS.find((p) => p.id === id) ?? null;
}
