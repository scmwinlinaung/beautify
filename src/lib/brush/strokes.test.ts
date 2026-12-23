import { describe, expect, it } from 'vitest';
import { cropUvToDisplay } from '../face/landmarks';
import type { BrushStroke, CropRect, Rotation } from '../../state/types';
import {
  brushGrid,
  cropUvToT,
  decimate,
  displayUvToCropUv,
  stampRadius,
  stampSpacing,
  strokesNeedBlur,
  tToCropUv,
} from './strokes';

const ROTATIONS: Rotation[] = [0, 90, 180, 270];
const FLIPS: [boolean, boolean][] = [
  [false, false],
  [true, false],
  [false, true],
  [true, true],
];

describe('displayUvToCropUv', () => {
  it('round-trips through cropUvToDisplay for every rotation and flip', () => {
    const samples: [number, number][] = [
      [0, 0],
      [0.25, 0.6],
      [0.5, 0.5],
      [0.9, 0.1],
      [1, 1],
    ];
    for (const rotation of ROTATIONS) {
      for (const [flipH, flipV] of FLIPS) {
        for (const p of samples) {
          const back = displayUvToCropUv(cropUvToDisplay(p, rotation, flipH, flipV), rotation, flipH, flipV);
          expect(back[0]).toBeCloseTo(p[0], 10);
          expect(back[1]).toBeCloseTo(p[1], 10);
        }
      }
    }
  });
});

describe('t-space conversion', () => {
  const crop: CropRect = { x: 0.1, y: 0.2, w: 0.5, h: 0.4 };

  it('round-trips cropUvToT / tToCropUv', () => {
    const p: [number, number] = [0.3, 0.7];
    const back = tToCropUv(cropUvToT(p, crop), crop);
    expect(back[0]).toBeCloseTo(p[0]);
    expect(back[1]).toBeCloseTo(p[1]);
  });

  it('maps crop corners into the crop rect', () => {
    expect(cropUvToT([0, 0], crop)).toEqual([crop.x, crop.y]);
    expect(cropUvToT([1, 1], crop)).toEqual([crop.x + crop.w, crop.y + crop.h]);
  });

  it('display → T stays inside the crop rect for all geometries', () => {
    for (const rotation of ROTATIONS) {
      for (const [flipH, flipV] of FLIPS) {
        const t = cropUvToT(
          displayUvToCropUv([0.42, 0.58], rotation, flipH, flipV),
          crop,
        );
        expect(t[0]).toBeGreaterThanOrEqual(crop.x - 1e-9);
        expect(t[0]).toBeLessThanOrEqual(crop.x + crop.w + 1e-9);
        expect(t[1]).toBeGreaterThanOrEqual(crop.y - 1e-9);
        expect(t[1]).toBeLessThanOrEqual(crop.y + crop.h + 1e-9);
      }
    }
  });
});

describe('brushGrid', () => {
  it('keeps grid px-per-display-px uniform', () => {
    // Tall photo: grid height in px / display height fraction must match width's.
    const aspect = 0.75; // 3:4 portrait
    const g = brushGrid(aspect);
    expect(g.w).toBe(512);
    // aspect = w/h → h = w/aspect = 682.67 → 683
    expect(g.h).toBe(Math.max(32, Math.round(512 / 0.75)));
    const pppxW = g.w / 1;
    const pppxH = g.h / (1 / aspect);
    expect(pppxH).toBeCloseTo(pppxW, 0);
  });

  it('clamps the short axis to 32 rows', () => {
    expect(brushGrid(30).h).toBe(32);
  });
});

describe('stamp geometry', () => {
  it('radius scales with size fraction and floors at 2', () => {
    expect(stampRadius(0.2, 512)).toBe(51.2);
    expect(stampRadius(0.001, 512)).toBe(2);
  });

  it('spacing is half the radius', () => {
    expect(stampSpacing(0.2, 512)).toBeCloseTo(stampRadius(0.2, 512) / 2, 10);
    expect(stampSpacing(0.2, 512)).toBeGreaterThanOrEqual(1.5);
  });
});

describe('decimate', () => {
  it('keeps the first point and drops near-duplicates', () => {
    const pts: [number, number][] = [
      [0, 0],
      [0.001, 0],
      [0.002, 0.001],
      [0.1, 0],
    ];
    const out = decimate(pts, 0.01);
    expect(out).toEqual([
      [0, 0],
      [0.1, 0],
    ]);
  });

  it('measures against the last kept point, not the previous input', () => {
    // 0 → 0.02 kept; then 0.03 (0.01 from kept) dropped; 0.05 (0.03 from kept) kept.
    const out = decimate(
      [
        [0, 0],
        [0.02, 0],
        [0.03, 0],
        [0.05, 0],
      ],
      0.01,
    );
    expect(out.map((p) => p[0])).toEqual([0, 0.02, 0.05]);
  });

  it('returns empty for empty input', () => {
    expect(decimate([], 0.01)).toEqual([]);
  });
});

describe('strokesNeedBlur', () => {
  const stroke = (type: BrushStroke['type']): BrushStroke => ({
    type,
    size: 0.1,
    strength: 0.5,
    points: [[0.5, 0.5]],
  });

  it('is true for smooth and blur strokes', () => {
    expect(strokesNeedBlur([stroke('smooth')])).toBe(true);
    expect(strokesNeedBlur([stroke('paint')])).toBe(false);
    expect(strokesNeedBlur([stroke('paint'), stroke('blur')])).toBe(true);
  });

  it('is false for whiten, paint, erase', () => {
    expect(strokesNeedBlur([stroke('whiten'), stroke('paint'), stroke('erase')])).toBe(false);
  });

  it('is false for no strokes', () => {
    expect(strokesNeedBlur([])).toBe(false);
  });
});
