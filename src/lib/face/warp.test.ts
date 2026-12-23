import { describe, expect, it } from 'vitest';
import { buildWarpParams, smoothClosed } from './landmarks';
import type { FaceData } from './landmarks';
import { MAX_CTRL } from '../gl/renderer';
import { NEUTRAL_RETOUCH, type RetouchState } from '../../state/types';

/** Upright synthetic portrait: oval ellipse centered at (0.5, 0.5). */
function makeFace(): FaceData {
  const oval: [number, number][] = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    oval.push([0.5 + 0.2 * Math.sin(a), 0.5 - 0.32 * Math.cos(a)]);
  }
  return {
    hasFace: true,
    oval,
    chin: [0.5, 0.82],
    forehead: [0.5, 0.18],
    eyeA: [0.42, 0.42],
    eyeB: [0.58, 0.42],
    mouthL: [0.43, 0.65],
    mouthR: [0.57, 0.65],
    lipTop: [0.5, 0.64],
    lipBottom: [0.5, 0.66],
    lipRing: [
      [0.43, 0.65],
      [0.45, 0.63],
      [0.48, 0.625],
      [0.5, 0.63],
      [0.52, 0.625],
      [0.55, 0.63],
      [0.57, 0.65],
      [0.55, 0.675],
      [0.52, 0.685],
      [0.5, 0.69],
      [0.48, 0.685],
      [0.45, 0.675],
    ],
    browL: [
      [0.38, 0.37],
      [0.4, 0.358],
      [0.42, 0.355],
      [0.44, 0.36],
      [0.455, 0.37],
    ],
    browR: [
      [0.545, 0.37],
      [0.56, 0.36],
      [0.58, 0.355],
      [0.6, 0.358],
      [0.62, 0.37],
    ],
    cheekL: [0.38, 0.52],
    cheekR: [0.62, 0.52],
    eyeOuterL: [0.385, 0.42],
    eyeOuterR: [0.615, 0.42],
    nosePts: {
      side: [
        [0.44, 0.55],
        [0.56, 0.55],
        [0.45, 0.54],
        [0.55, 0.54],
      ],
      bridge: [0.5, 0.5],
      spanPx: 96,
    },
    mouthLine: [
      [0.43, 0.65],
      [0.57, 0.65],
    ],
    eyeWidthPx: 48,
    mouthWidthPx: 112,
    faceWidthPx: 320,
    faceHeightPx: 768,
    displayW: 800,
    displayH: 1200,
  };
}

const retouch = (over: Partial<RetouchState>): RetouchState => ({
  ...NEUTRAL_RETOUCH,
  ...over,
});

describe('buildWarpParams double chin', () => {
  it('adds no control points at slider 0', () => {
    const face = makeFace();
    expect(buildWarpParams(face, retouch({ chin: 0 })).ctrl).toHaveLength(0);
  });

  it('pushes submental points below the jaw, lifted against the face axis', () => {
    const face = makeFace();
    const { ctrl } = buildWarpParams(face, retouch({ chin: 100 }));
    // chin center + two samples toward each jaw angle.
    expect(ctrl.length).toBeGreaterThanOrEqual(4);
    expect(ctrl.length).toBeLessThanOrEqual(5);
    for (const c of ctrl) {
      // Below the jaw arc — the arc spans y 0.66 (angles) to 0.82 (chin),
      // and every src sits a fixed depth under its arc point.
      expect(c.src[1]).toBeGreaterThan(0.66);
      // Lift is upward, i.e. against the vertical face axis.
      expect(c.delta[1]).toBeLessThan(0);
      expect(c.delta[0]).toBeCloseTo(0, 5);
      expect(c.radius).toBeGreaterThan(0);
    }
    // Center point lifts hardest.
    const lifts = ctrl.map((c) => -c.delta[1]);
    expect(Math.max(...lifts)).toBeCloseTo(0.16 * (768 / 1200), 5);
  });

  it('scales the lift with the slider', () => {
    const face = makeFace();
    const half = buildWarpParams(face, retouch({ chin: 50 })).ctrl;
    const full = buildWarpParams(face, retouch({ chin: 100 })).ctrl;
    expect(half).toHaveLength(full.length);
    const sum = (cs: typeof half) => cs.reduce((a, c) => a + Math.hypot(c.delta[0], c.delta[1]), 0);
    expect(sum(half)).toBeCloseTo(sum(full) / 2, 5);
  });

  it('stays within the control-point budget with every slider maxed', () => {
    const face = makeFace();
    const { ctrl } = buildWarpParams(
      face,
      retouch({
        slim: 100,
        jaw: 100,
        cheek: 100,
        chin: 100,
        forehead: 100,
        nose: 100,
        mouthWidth: 100,
        eyeSize: 100,
        smile: 100,
        eyeDist: 100,
        eyeTilt: 100,
      }),
    );
    expect(ctrl.length).toBeLessThanOrEqual(MAX_CTRL);
    // Smile and eye-tilt lift upward (negative y in display space).
    const smileCtrl = buildWarpParams(face, retouch({ smile: 100 })).ctrl;
    expect(smileCtrl).toHaveLength(2);
    for (const c of smileCtrl) expect(c.delta[1]).toBeLessThan(0);
    const tiltCtrl = buildWarpParams(face, retouch({ eyeTilt: 100 })).ctrl;
    expect(tiltCtrl).toHaveLength(2);
    for (const c of tiltCtrl) expect(c.delta[1]).toBeLessThan(0);
    // Eye distance spreads the eyes: left eye moves left, right eye right.
    const distCtrl = buildWarpParams(face, retouch({ eyeDist: 100 })).ctrl;
    expect(distCtrl).toHaveLength(2);
    expect(distCtrl[0].delta[0]).toBeLessThan(0);
    expect(distCtrl[1].delta[0]).toBeGreaterThan(0);
  });

  it('smooths moved/unmoved alternation on the contour ring (no scalloping)', () => {
    // The scalloping regression shape: odd ring indices hold a full delta,
    // even ones zero (moved/unmoved alternation). After smoothing, adjacent
    // points must differ by well under the full delta.
    const big: [number, number] = [0.01, -0.004];
    const alternated = Array.from({ length: 36 }, (_, i) =>
      i % 2 === 0 ? big : ([0, 0] as [number, number]),
    );
    const smoothed = smoothClosed(alternated, 3, 2);
    for (let i = 0; i < smoothed.length - 1; i++) {
      const diff = Math.hypot(
        smoothed[i][0] - smoothed[i + 1][0],
        smoothed[i][1] - smoothed[i + 1][1],
      );
      expect(diff).toBeLessThan(0.3 * Math.hypot(big[0], big[1]));
    }
    // And the mean is preserved (smoothing must not shrink the reshape).
    const mean = smoothed.reduce(
      (a, [x, y]) => [a[0] + x / smoothed.length, a[1] + y / smoothed.length],
      [0, 0],
    );
    expect(mean[0]).toBeCloseTo(big[0] / 2, 5);
    expect(mean[1]).toBeCloseTo(big[1] / 2, 5);
  });

  it('keeps slim deltas below the background-tear clamp', () => {
    const face = makeFace();
    const { ctrl } = buildWarpParams(face, retouch({ slim: 100 }));
    const maxDisp = 0.055 * (face.faceWidthPx / face.displayH);
    for (const c of ctrl) {
      expect(Math.hypot(c.delta[0], c.delta[1])).toBeLessThanOrEqual(maxDisp + 1e-9);
    }
  });
});
