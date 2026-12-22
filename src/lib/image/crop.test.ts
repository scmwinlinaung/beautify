import { describe, expect, it } from 'vitest';
import {
  clampCropRect,
  fitAspectCrop,
  rotateCropRect,
  rectTToDisplay,
  rectDisplayToT,
  FULL_FRAME,
} from './crop';
import type { CropRect, Rotation } from '../../state/types';

describe('clampCropRect', () => {
  it('keeps a valid rect untouched', () => {
    const r = { x: 0.2, y: 0.2, w: 0.5, h: 0.5 };
    expect(clampCropRect(r)).toEqual(r);
  });

  it('pulls out-of-bounds rects inside', () => {
    const r = clampCropRect({ x: -0.2, y: 0.6, w: 0.8, h: 0.7 });
    expect(r.x).toBe(0);
    expect(r.y + r.h).toBeLessThanOrEqual(1);
    expect(r.w).toBeLessThanOrEqual(1);
  });

  it('enforces minimum size', () => {
    const r = clampCropRect({ x: 0.4, y: 0.4, w: 0.01, h: 0.02 });
    expect(r.w).toBeGreaterThanOrEqual(0.1);
    expect(r.h).toBeGreaterThanOrEqual(0.1);
    expect(r.x + r.w).toBeLessThanOrEqual(1);
  });
});

describe('fitAspectCrop', () => {
  it('fills full frame for matching aspect', () => {
    const r = fitAspectCrop({ x: 0.1, y: 0.1, w: 0.5, h: 0.5 }, 1, 1000, 1000, 0);
    expect(r).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });

  it('produces 16:9 on a square source', () => {
    const r = fitAspectCrop({ x: 0.25, y: 0.25, w: 0.5, h: 0.5 }, 16 / 9, 1000, 1000, 0);
    expect(r.w).toBeCloseTo(1, 5);
    expect(r.h).toBeCloseTo(9 / 16, 5);
    expect((r.w * 1000) / (r.h * 1000)).toBeCloseTo(16 / 9, 5);
  });

  it('swaps aspect under 90° rotation', () => {
    // 9:16 displayed with 90° rotation → crop space is 16:9 (wide)
    const r = fitAspectCrop({ x: 0.25, y: 0.25, w: 0.5, h: 0.5 }, 9 / 16, 1000, 1000, 90);
    expect(r.w).toBeCloseTo(1, 5);
    expect(r.w / r.h).toBeGreaterThan(1);
  });
});

describe('rotateCropRect', () => {
  it('maps the same visual region through a 90° turn', () => {
    // Top-right quadrant, rotate content 90° CW → region moves to bottom-right quadrant
    const r = rotateCropRect({ x: 0.5, y: 0, w: 0.5, h: 0.5 }, 0, 90);
    expect(r).toEqual({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
  });

  it('full-frame stays full-frame across turns', () => {
    expect(rotateCropRect(FULL_FRAME, 0, 90)).toEqual(FULL_FRAME);
    expect(rotateCropRect(FULL_FRAME, 0, 180)).toEqual(FULL_FRAME);
    expect(rotateCropRect(FULL_FRAME, 0, 270)).toEqual(FULL_FRAME);
  });

  it('four turns return to start', () => {
    const r0 = { x: 0.2, y: 0.3, w: 0.4, h: 0.3 };
    let r = r0;
    let rot: Rotation = 0;
    const turns: Rotation[] = [90, 180, 270, 0];
    for (const to of turns) {
      r = rotateCropRect(r, rot, to);
      rot = to;
    }
    expect(r.x).toBeCloseTo(r0.x, 6);
    expect(r.y).toBeCloseTo(r0.y, 6);
    expect(r.w).toBeCloseTo(r0.w, 6);
    expect(r.h).toBeCloseTo(r0.h, 6);
  });
});

describe('rect projection round-trip', () => {
  const rect: CropRect = { x: 0.2, y: 0.3, w: 0.4, h: 0.25 };
  const cases: [Rotation, boolean, boolean][] = [
    [0, false, false],
    [90, false, false],
    [180, false, false],
    [270, false, false],
    [90, true, false],
    [270, false, true],
    [180, true, true],
  ];

  for (const [rotation, flipH, flipV] of cases) {
    it(`round-trips rotation=${rotation} flipH=${flipH} flipV=${flipV}`, () => {
      const display = rectTToDisplay(rect, rotation, flipH, flipV);
      const back = rectDisplayToT(display, rotation, flipH, flipV);
      expect(back.x).toBeCloseTo(rect.x, 6);
      expect(back.y).toBeCloseTo(rect.y, 6);
      expect(back.w).toBeCloseTo(rect.w, 6);
      expect(back.h).toBeCloseTo(rect.h, 6);
    });

    it(`stays in bounds rotation=${rotation} flipH=${flipH} flipV=${flipV}`, () => {
      const d = rectTToDisplay(rect, rotation, flipH, flipV);
      expect(d.x).toBeGreaterThanOrEqual(-1e-9);
      expect(d.y).toBeGreaterThanOrEqual(-1e-9);
      expect(d.x + d.w).toBeLessThanOrEqual(1 + 1e-9);
      expect(d.y + d.h).toBeLessThanOrEqual(1 + 1e-9);
    });
  }

  it('90° CW moves top-right quadrant to bottom-right', () => {
    const d = rectTToDisplay({ x: 0.5, y: 0, w: 0.5, h: 0.5 }, 90, false, false);
    expect(d).toEqual({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
  });
});
