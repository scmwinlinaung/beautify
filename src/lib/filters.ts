/**
 * Parametric filter presets — scalar recipes consumed by the filter shader
 * pass. Original recipes; no LUT assets. Intensity (0..100) lerps every field
 * toward identity, so the slider works uniformly for all presets.
 */
export interface FilterRecipe {
  id: string;
  name: string;
  exposure?: number;
  contrast?: number;
  saturation?: number;
  vibrance?: number;
  temperature?: number;
  fade?: number;
  shadowTint?: [number, number, number];
  shadowTintAmt?: number;
  highTint?: [number, number, number];
  highTintAmt?: number;
}

export const FILTER_PRESETS: FilterRecipe[] = [
  { id: 'natural', name: 'Natural', vibrance: 0.1, contrast: 0.05 },
  { id: 'bright', name: 'Bright', exposure: 0.12, contrast: 0.04, vibrance: 0.08 },
  { id: 'soft-portrait', name: 'Soft Portrait', exposure: 0.06, fade: 0.25, temperature: 0.06, vibrance: 0.05 },
  { id: 'vivid', name: 'Vivid', contrast: 0.16, vibrance: 0.3, saturation: 0.12 },
  { id: 'vivid-cool', name: 'Vivid Cool', contrast: 0.14, vibrance: 0.22, temperature: -0.14 },
  { id: 'warm-glow', name: 'Warm Glow', exposure: 0.05, temperature: 0.22, fade: 0.1, shadowTint: [0.93, 0.78, 0.66], shadowTintAmt: 0.3 },
  { id: 'golden-hour', name: 'Golden Hour', exposure: 0.08, temperature: 0.3, fade: 0.12, highTint: [0.98, 0.86, 0.7], highTintAmt: 0.35 },
  { id: 'film-400', name: 'Film 400', contrast: 0.1, fade: 0.3, saturation: -0.06, shadowTint: [0.9, 0.88, 0.95], shadowTintAmt: 0.2 },
  { id: 'retro-90s', name: 'Retro 90s', fade: 0.4, temperature: 0.1, contrast: -0.05, saturation: -0.15, shadowTint: [0.85, 0.9, 0.98], shadowTintAmt: 0.25 },
  { id: 'clean-mono', name: 'Clean Mono', saturation: -1, contrast: 0.08 },
  { id: 'mono-contrast', name: 'Mono Contrast', saturation: -1, contrast: 0.22 },
  { id: 'silver-soft', name: 'Silver Soft', saturation: -1, fade: 0.2, contrast: 0.05 },
  { id: 'fade-airy', name: 'Fade Airy', fade: 0.45, exposure: 0.08, contrast: -0.08, saturation: -0.1 },
  { id: 'moody', name: 'Moody', exposure: -0.08, contrast: 0.18, saturation: -0.12, shadowTint: [0.82, 0.85, 0.9], shadowTintAmt: 0.3 },
  { id: 'portrait-pink', name: 'Portrait Pink', temperature: 0.08, vibrance: 0.1, highTint: [1, 0.9, 0.92], highTintAmt: 0.3 },
  { id: 'pastel', name: 'Pastel', fade: 0.3, vibrance: 0.15, exposure: 0.06, temperature: 0.04 },
  { id: 'emerald', name: 'Emerald', shadowTint: [0.8, 0.95, 0.88], shadowTintAmt: 0.3, contrast: 0.1, saturation: -0.05 },
  { id: 'punch', name: 'Punch', vibrance: 0.4, contrast: 0.12, exposure: 0.03 },
  { id: 'sunset', name: 'Sunset', temperature: 0.2, vibrance: 0.2, highTint: [1, 0.8, 0.62], highTintAmt: 0.4, shadowTint: [0.9, 0.75, 0.85], shadowTintAmt: 0.2 },
];

export function getFilterRecipe(id: string | null): FilterRecipe | null {
  if (!id) return null;
  return FILTER_PRESETS.find((p) => p.id === id) ?? null;
}
