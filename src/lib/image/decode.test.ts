import { describe, expect, it } from 'vitest';
import { computeWorkingDims } from './decode';

describe('computeWorkingDims', () => {
  it('leaves small images untouched', () => {
    expect(computeWorkingDims(1080, 1920)).toEqual({
      width: 1080,
      height: 1920,
      scaled: false,
    });
  });

  it('passes a 12MP photo through untouched at the default cap', () => {
    expect(computeWorkingDims(4000, 3000)).toEqual({
      width: 4000,
      height: 3000,
      scaled: false,
    });
  });

  it('downscales aspect-preserving above the cap', () => {
    const r = computeWorkingDims(8192, 4096);
    expect(r.scaled).toBe(true);
    expect(r.width).toBe(4096);
    expect(r.height).toBe(2048);
  });

  it('handles portrait orientation above the cap', () => {
    const r = computeWorkingDims(3024, 6048);
    expect(r.height).toBe(4096);
    expect(Math.round(r.width)).toBe(Math.round((3024 / 6048) * 4096));
  });

  it('respects a custom cap', () => {
    expect(computeWorkingDims(2000, 1000, 1000)).toEqual({
      width: 1000,
      height: 500,
      scaled: true,
    });
  });
});
