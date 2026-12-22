import { describe, expect, it } from 'vitest';
import { CLASS_BODY_SKIN, CLASS_FACE_SKIN, combineSkin } from './skinCombine';

describe('combineSkin', () => {
  it('takes the max of the face and body skin probabilities', () => {
    const face = new Float32Array([0.0, 0.9, 0.3]);
    const body = new Float32Array([0.7, 0.1, 0.3]);
    const out = combineSkin(face, body);
    expect(out).toHaveLength(3);
    expect(out[0]).toBeCloseTo(0.7);
    expect(out[1]).toBeCloseTo(0.9);
    expect(out[2]).toBeCloseTo(0.3);
  });

  it('handles non-overlapping lengths without overrun', () => {
    const face = new Float32Array([1]);
    const body = new Float32Array([0.2, 0.8]);
    expect(Array.from(combineSkin(face, body))).toEqual([1]);
  });

  it('exposes the multiclass model class indices', () => {
    expect(CLASS_FACE_SKIN).toBe(3);
    expect(CLASS_BODY_SKIN).toBe(2);
  });
});
