import type { CropRect, Rotation, RetouchState } from '../../state/types';
import { MAX_CTRL, type WarpParams } from '../gl/renderer';
import { loadFaceLandmarker, retryFaceLandmarkerOnCpu } from './faceLandmarker';

/** EditState fields the detector reads — the self-test passes a plain stub. */
export interface DetectFrame {
  crop: CropRect;
  rotation: Rotation;
  flipH: boolean;
  flipV: boolean;
}

/**
 * Canonical MediaPipe FaceMesh topology (public model-output indices).
 * Coordinates are normalized to the detection canvas, y measured downward.
 */
const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152,
  148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];
const CHIN = 152;
const FOREHEAD = 10;
const TEMPLE_L = 234;
const TEMPLE_R = 454;
/** Iris centers when refinedLandmarks are present, else corner averages. */
const IRIS_L = 468;
const IRIS_R = 473;
const EYE_L_CORNERS = [33, 133, 159, 145];
const EYE_R_CORNERS = [362, 263, 386, 374];
const EYE_L_OUTER = 33;
const EYE_L_INNER = 133;
const EYE_R_OUTER = 263;
const EYE_R_INNER = 362;
const MOUTH_L = 61;
const MOUTH_R = 291;
const UPPER_LIP_INNER = 13;
const LOWER_LIP_INNER = 14;
/** Outer-lip ring (upper chain + lower chain joined at the corners). */
const LIP_RING = [
  61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146,
];
/** Brow ridges. */
const BROW_L = [70, 63, 105, 66, 107];
const BROW_R = [336, 296, 334, 293, 300];
/** Blush anchor points. */
const CHEEK_L = 50;
const CHEEK_R = 280;
/** Nose alae + wings + bridge for the nose-width reshape. */
const NOSE_ALAE_L = 129;
const NOSE_ALAE_R = 358;
const NOSE_WING_L = 98;
const NOSE_WING_R = 327;
const NOSE_BRIDGE = 168;

/** Face geometry in display space (crop after rotation+flip), y down. */
export interface FaceData {
  hasFace: true;
  /** Face-oval polygon, display uv (y down), same order as FACE_OVAL. */
  oval: [number, number][];
  chin: [number, number];
  forehead: [number, number];
  eyeA: [number, number];
  eyeB: [number, number];
  mouthL: [number, number];
  mouthR: [number, number];
  /** Inner-lip gap (points 13/14, display uv) — teeth-zone bounds. */
  lipTop: [number, number];
  lipBottom: [number, number];
  /** Outer-lip ring polygon (display uv) — lipstick zone. */
  lipRing: [number, number][];
  /** Brow ridge polylines (display uv) — brow darken zone. */
  browL: [number, number][];
  browR: [number, number][];
  /** Blush anchors (display uv). */
  cheekL: [number, number];
  cheekR: [number, number];
  /** Outer eye corners (display uv) — eye-tilt reshape. */
  eyeOuterL: [number, number];
  eyeOuterR: [number, number];
  /** Nose reshape points (alae + wings) with the bridge reference. */
  nosePts: { side: [number, number][]; bridge: [number, number]; spanPx: number };
  /** Mouth corners (display uv) — mouth-width reshape pushes them apart. */
  mouthLine: [[number, number], [number, number]];
  /** Outer-corner eye width, display px. */
  eyeWidthPx: number;
  /** Corner-to-corner mouth width, display px. */
  mouthWidthPx: number;
  /** Temple-to-temple width, display px. */
  faceWidthPx: number;
  /** Forehead-to-chin height, display px. */
  faceHeightPx: number;
  /** Display dims in px (crop dims with the 90/270 swap). */
  displayW: number;
  displayH: number;
}

export type FaceDetection = FaceData | null;

interface Landmark {
  x: number;
  y: number;
}

/** One CW 90° turn in uv space, y down (matches rotateCropRect's rect math). */
function turnPoint(p: [number, number]): [number, number] {
  return [1 - p[1], p[0]];
}

/** Circular box smoothing over a closed ring (the oval wraps
 *  forehead→chin→forehead, so the window also blends across the seam).
 *  box(win) applied `passes` times ≈ a gaussian of σ ≈ win·√(2·passes/3). */
export function smoothClosed(
  vals: [number, number][],
  win: number,
  passes: number,
): [number, number][] {
  const n = vals.length;
  let a = vals;
  for (let p = 0; p < passes; p++) {
    a = a.map((_, i) => {
      let x = 0;
      let y = 0;
      for (let j = -win; j <= win; j++) {
        const v = a[(i + j + n) % n];
        x += v[0];
        y += v[1];
      }
      return [x / (2 * win + 1), y / (2 * win + 1)] as [number, number];
    });
  }
  return a;
}

function flipPoint(p: [number, number], flipH: boolean, flipV: boolean): [number, number] {
  return [flipH ? 1 - p[0] : p[0], flipV ? 1 - p[1] : p[1]];
}

/** Crop uv → display uv (the P1 baked rotation+flip). */
export function cropUvToDisplay(
  p: [number, number],
  rotation: Rotation,
  flipH: boolean,
  flipV: boolean,
): [number, number] {
  const turns = ((rotation / 90) % 4 + 4) % 4;
  let q = p;
  for (let i = 0; i < turns; i++) q = turnPoint(q);
  return flipPoint(q, flipH, flipV);
}

function clampCrop(crop: CropRect): CropRect {
  const x0 = Math.max(0, Math.min(1, crop.x));
  const y0 = Math.max(0, Math.min(1, crop.y));
  return { x: x0, y: y0, w: Math.min(1 - x0, crop.w), h: Math.min(1 - y0, crop.h) };
}

/**
 * detect() with one CPU-delegate retry when the GPU delegate throws at
 * detect-time (some iOS WKWebViews create the GPU instance fine, then fail
 * on the first inference).
 */
async function detectWithRetry(canvas: HTMLCanvasElement) {
  let landmarker = await loadFaceLandmarker();
  try {
    return landmarker.detect(canvas);
  } catch (e) {
    console.warn('[retouch] GPU face detect failed, retrying on CPU', e);
    landmarker = await retryFaceLandmarkerOnCpu();
    return landmarker.detect(canvas);
  }
}

/**
 * Detects the face and maps all landmarks into display uv. Returns null when
 * no attempt finds a face. Beyond the straight ≤640px snapshot it retries all
 * four rotations (EXIF double-rotation makes upright photos sideways or
 * upside-down to the detector) plus a center zoom for small faces in a big
 * frame — each attempt only runs when the previous ones find nothing.
 */
export async function detectFaceData(
  bitmap: ImageBitmap,
  frame: DetectFrame,
  srcW: number,
  srcH: number,
): Promise<FaceDetection> {
  for (const quarterTurns of [0, 1, 2, 3]) {
    const found = await detectAttempt(bitmap, frame, srcW, srcH, quarterTurns, 1);
    if (found) return found;
    if (quarterTurns > 0) console.info(`[retouch] no face at ${quarterTurns * 90}°`);
  }
  console.info('[retouch] no face at any rotation — retrying center zoom');
  const zoomed = await detectAttempt(bitmap, frame, srcW, srcH, 0, 0.5);
  if (zoomed) return zoomed;
  return detectAttempt(bitmap, frame, srcW, srcH, 1, 0.5);
}

/**
 * One detection pass: draws the crop region (rotated by quarterTurns·90° CW
 * and/or zoomed to the center `zoom` fraction) into a ≤640px canvas, detects,
 * and maps landmarks back into full-crop uv before building FaceData.
 */
async function detectAttempt(
  bitmap: ImageBitmap,
  frame: DetectFrame,
  srcW: number,
  srcH: number,
  quarterTurns: number,
  zoom: number,
): Promise<FaceDetection> {
  const crop = clampCrop(frame.crop);
  const cw = Math.max(1, Math.round(crop.w * srcW));
  const ch = Math.max(1, Math.round(crop.h * srcH));
  // Center zoom sub-rect (uv margins so zoom=1 is the identity mapping).
  const margin = (1 - zoom) / 2;
  const sx = Math.round((crop.x + crop.w * margin) * srcW);
  const sy = Math.round((crop.y + crop.h * margin) * srcH);
  const sw = Math.max(1, Math.round(crop.w * zoom * srcW));
  const sh = Math.max(1, Math.round(crop.h * zoom * srcH));
  const scale = Math.min(1, 640 / Math.max(sw, sh));
  const dw = Math.max(32, Math.round(sw * scale));
  const dh = Math.max(32, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  if (quarterTurns % 2 === 1) {
    canvas.width = dh;
    canvas.height = dw;
  } else {
    canvas.width = dw;
    canvas.height = dh;
  }
  const turns = ((quarterTurns % 4) + 4) % 4;
  if (turns === 1) {
    ctx.translate(dh, 0);
    ctx.rotate(Math.PI / 2);
  } else if (turns === 2) {
    ctx.translate(dw, dh);
    ctx.rotate(Math.PI);
  } else if (turns === 3) {
    ctx.translate(0, dw);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, dw, dh);

  const result = await detectWithRetry(canvas);
  const lms: Landmark[] | undefined = result.faceLandmarks?.[0];
  if (!lms || lms.length === 0) return null;

  // Landmarks are normalized to the detection canvas; map back into crop uv
  // (undo the canvas rotation, then the center zoom).
  const toCropUv = (i: number): [number, number] => {
    let u = lms[i].x;
    let v = lms[i].y;
    if (turns === 1) {
      const prevU = u;
      u = v;
      v = 1 - prevU;
    } else if (turns === 2) {
      u = 1 - u;
      v = 1 - v;
    } else if (turns === 3) {
      const prevU = u;
      u = 1 - v;
      v = prevU;
    }
    return [crop.x + crop.w * (margin + u * zoom), crop.y + crop.h * (margin + v * zoom)];
  };
  // Display px == crop px in magnitude (rotation/flips preserve length).
  const rot = frame.rotation;
  const displayW = rot === 90 || rot === 270 ? ch : cw;
  const displayH = rot === 90 || rot === 270 ? cw : ch;

  const distPx = (a: [number, number], b: [number, number]) =>
    Math.hypot((a[0] - b[0]) * cw, (a[1] - b[1]) * ch);

  const map = (i: number) => cropUvToDisplay(toCropUv(i), rot, frame.flipH, frame.flipV);
  const oval = FACE_OVAL.map((i) => map(i));

  const avg = (idx: number[]) => {
    let x = 0;
    let y = 0;
    for (const i of idx) {
      x += lms[i].x;
      y += lms[i].y;
    }
    return cropUvToDisplay([x / idx.length, y / idx.length], rot, frame.flipH, frame.flipV);
  };

  const eyeA = lms.length > IRIS_L ? map(IRIS_L) : avg(EYE_L_CORNERS);
  const eyeB = lms.length > IRIS_R ? map(IRIS_R) : avg(EYE_R_CORNERS);
  const eyeWidthPx = Math.max(
    distPx(map(EYE_L_OUTER), map(EYE_L_INNER)),
    distPx(map(EYE_R_OUTER), map(EYE_R_INNER)),
  );

  return {
    hasFace: true,
    oval,
    chin: map(CHIN),
    forehead: map(FOREHEAD),
    eyeA,
    eyeB,
    mouthL: map(MOUTH_L),
    mouthR: map(MOUTH_R),
    lipTop: map(UPPER_LIP_INNER),
    lipBottom: map(LOWER_LIP_INNER),
    lipRing: LIP_RING.map((i) => map(i)),
    browL: BROW_L.map((i) => map(i)),
    browR: BROW_R.map((i) => map(i)),
    cheekL: map(CHEEK_L),
    cheekR: map(CHEEK_R),
    eyeOuterL: map(EYE_L_OUTER),
    eyeOuterR: map(EYE_R_OUTER),
    nosePts: {
      side: [map(NOSE_ALAE_L), map(NOSE_ALAE_R), map(NOSE_WING_L), map(NOSE_WING_R)],
      bridge: map(NOSE_BRIDGE),
      spanPx: distPx(map(NOSE_ALAE_L), map(NOSE_ALAE_R)),
    },
    mouthLine: [map(MOUTH_L), map(MOUTH_R)],
    eyeWidthPx,
    mouthWidthPx: distPx(map(MOUTH_L), map(MOUTH_R)),
    faceWidthPx: distPx(map(TEMPLE_L), map(TEMPLE_R)),
    faceHeightPx: distPx(map(FOREHEAD), map(CHIN)),
    displayW,
    displayH,
  };
}

/**
 * Builds the warp-field control points in square space (sq.x = uv.x * aspect,
 * one sq unit = displayH px) so falloff circles stay circular.
 * Face-oval subsets are selected geometrically by their axis parameter
 * t (0 at the forehead, 1 at the chin) so no index archaeology is needed.
 */
export function buildWarpParams(face: FaceData, retouch: RetouchState): WarpParams {
  const aspect = face.displayW / face.displayH;
  const pxToSq = (px: number) => px / face.displayH;
  const toSq = (p: [number, number]): [number, number] => [p[0] * aspect, p[1]];

  const params: WarpParams = { aspect, ctrl: [], eyes: [] };

  const forehead = toSq(face.forehead);
  const chin = toSq(face.chin);
  const vx = chin[0] - forehead[0];
  const vy = chin[1] - forehead[1];
  const vLen2 = vx * vx + vy * vy || 1;
  const faceRadius = 0.38 * pxToSq(face.faceWidthPx);

  // Axis parameter + inward vector for an oval point.
  const ovalInfo = (p: [number, number]) => {
    const q = toSq(p);
    const t = Math.max(0, Math.min(1, ((q[0] - forehead[0]) * vx + (q[1] - forehead[1]) * vy) / vLen2));
    return { q, t, inward: [forehead[0] + vx * t - q[0], forehead[1] + vy * t - q[1]] as [number, number] };
  };
  const push = (p: [number, number], d: [number, number], radius: number) => {
    if (params.ctrl.length < MAX_CTRL) params.ctrl.push({ src: p, delta: d, radius });
  };

  const anyReshape =
    retouch.slim > 0 ||
    retouch.jaw > 0 ||
    retouch.cheek > 0 ||
    retouch.forehead > 0;
  if (anyReshape) {
    // Slim+jaw+cheek+forehead contributions MERGE into one dense delta per
    // oval point, the ring is smoothed circularly (the oval is a closed loop,
    // so the filter also bridges the forehead wrap seam), then every other
    // point is pushed with a wide radius — the contour moves as one coherent
    // curve instead of scalloping between moved/unmoved neighbors.
    const deltas: [number, number][] = face.oval.map((p) => {
      const { t, inward } = ovalInfo(p);
      let d: [number, number] = [0, 0];
      if (retouch.slim > 0.001) {
        // Overall narrowing: near-zero at temples, strongest at the jaw.
        const k = 0.38 * (retouch.slim / 100) * (0.22 + 0.78 * t * t);
        d = [d[0] + inward[0] * k, d[1] + inward[1] * k];
      }
      if (retouch.jaw > 0.001 && t > 0.6) {
        const k = 0.5 * (retouch.jaw / 100) * ((t - 0.6) / 0.4);
        d = [d[0] + inward[0] * k, d[1] + inward[1] * k];
      }
      if (retouch.cheek > 0.001 && t > 0.15 && t < 0.5) {
        // Horizontal-only cheekbone narrowing.
        const k = 0.3 * (retouch.cheek / 100) * (1 - Math.abs((t - 0.32) / 0.18));
        d = [d[0] + inward[0] * k, d[1]];
      }
      if (retouch.forehead > 0.001 && t < 0.12) {
        // Pull the hairline down toward the eye midpoint.
        const k = 0.45 * (retouch.forehead / 100) * (1 - t / 0.12);
        d = [d[0] + vx * k, d[1] + vy * k];
      }
      return d;
    });
    const smoothed = smoothClosed(deltas, 3, 2);
    // Displacement clamp — keeps extreme slider values from tearing hair /
    // background right at the contour.
    const maxDisp = 0.055 * pxToSq(face.faceWidthPx);
    for (let i = 0; i < smoothed.length; i += 2) {
      let [dx, dy] = smoothed[i];
      const mag = Math.hypot(dx, dy);
      if (mag > maxDisp) {
        dx *= maxDisp / mag;
        dy *= maxDisp / mag;
      }
      if (mag > 1e-5) push(face.oval[i], [dx, dy], faceRadius);
    }
  }

  if (retouch.chin > 0.001) {
    // Double chin: lift the submental band up toward the jawline. Control
    // points sit just below the jaw arc (strongest under the chin, fading
    // toward the jaw angles), pulled back along the face axis — so the fix
    // follows the head tilt, not image-vertical.
    const vLen = Math.sqrt(vLen2);
    const ax = vx / vLen;
    const ay = vy / vLen;
    const px = -ay;
    const py = ax;
    // Jaw angles: the widest oval points behind the chin (t 0.7..0.98).
    let cornerL: [number, number] | null = null;
    let cornerR: [number, number] | null = null;
    let bestL = 0;
    let bestR = 0;
    for (let i = 0; i < face.oval.length; i += 2) {
      const { q, t } = ovalInfo(face.oval[i]);
      if (t < 0.7 || t > 0.98) continue;
      const side = (q[0] - chin[0]) * px + (q[1] - chin[1]) * py;
      if (side < 0 && -side > bestL) {
        bestL = -side;
        cornerL = q;
      } else if (side > 0 && side > bestR) {
        bestR = side;
        cornerR = q;
      }
    }
    const faceLen = pxToSq(face.faceHeightPx);
    const lift = 0.16 * (retouch.chin / 100) * faceLen;
    const depth = 0.08 * faceLen;
    const radius = 1.2 * faceRadius;
    const addLift = (q: [number, number], w: number) => {
      push(
        [q[0] + ax * depth, q[1] + ay * depth],
        [-ax * lift * w, -ay * lift * w],
        radius,
      );
    };
    addLift(chin, 1);
    for (const c of [cornerL, cornerR]) {
      if (!c) continue;
      for (const f of [0.4, 0.75]) {
        addLift([chin[0] + (c[0] - chin[0]) * f, chin[1] + (c[1] - chin[1]) * f], 1 - 0.55 * f);
      }
    }
  }

  if (retouch.nose > 0.001 && face.nosePts) {
    const bridgeX = toSq(face.nosePts.bridge)[0];
    const radius = 0.5 * pxToSq(face.nosePts.spanPx);
    for (const p of face.nosePts.side) {
      // Horizontal pull toward the bridge line.
      const dx = (bridgeX - toSq(p)[0]) * 0.22 * (retouch.nose / 100);
      push(p, [dx, 0], radius);
    }
  }

  if (retouch.mouthWidth > 0.001 && face.mouthLine) {
    const [a, b] = face.mouthLine;
    const qa = toSq(a);
    const qb = toSq(b);
    const len = Math.hypot(qb[0] - qa[0], qb[1] - qa[1]) || 1;
    const ux = (qb[0] - qa[0]) / len;
    const uy = (qb[1] - qa[1]) / len;
    const radius = 0.55 * pxToSq(face.mouthWidthPx);
    const k = 0.12 * (retouch.mouthWidth / 100);
    push(a, [-ux * len * k, -uy * len * k], radius);
    push(b, [ux * len * k, uy * len * k], radius);
  }

  if (retouch.eyeSize > 0.001) {
    const r = 1.3 * pxToSq(face.eyeWidthPx);
    for (const center of [face.eyeA, face.eyeB]) {
      params.eyes.push({ center, scale: 1 + 0.22 * (retouch.eyeSize / 100), radius: r });
    }
  }

  if (retouch.smile > 0.001) {
    // Lift the mouth corners (y up = negative in display space) so the lip
    // line curves upward; the mouth center stays put.
    const k = 0.3 * (retouch.smile / 100);
    const radius = 0.45 * pxToSq(face.mouthWidthPx);
    for (const p of face.mouthLine) push(toSq(p), [0, -k * pxToSq(face.mouthWidthPx)], radius);
  }

  if (retouch.eyeDist > 0.001) {
    // Move the eye centers apart (or together when negative) along the
    // eye-to-eye axis; positive = wider set.
    const [a, b] = [toSq(face.eyeA), toSq(face.eyeB)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const ux = (b[0] - a[0]) / len;
    const uy = (b[1] - a[1]) / len;
    const k = 0.18 * (retouch.eyeDist / 100) * pxToSq(face.eyeWidthPx);
    const radius = 0.9 * pxToSq(face.eyeWidthPx);
    push(a, [-ux * k, -uy * k], radius);
    push(b, [ux * k, uy * k], radius);
  }

  if (retouch.eyeTilt > 0.001) {
    // Cat-eye lift: raise the outer corners (y up = negative).
    const k = 0.35 * (retouch.eyeTilt / 100);
    const radius = 0.5 * pxToSq(face.eyeWidthPx);
    push(toSq(face.eyeOuterL), [0, -k * pxToSq(face.eyeWidthPx)], radius);
    push(toSq(face.eyeOuterR), [0, -k * pxToSq(face.eyeWidthPx)], radius);
  }

  return params;
}

export interface FaceSelfTestResult {
  /** The detector found the bundled test face on this device. */
  ok: boolean;
  /** Short human-readable outcome for the diagnostics row. */
  detail: string;
}

/**
 * Runs the full detection cascade on a bundled known-good face so the
 * no-face screen can tell "the model is broken on this device" apart from
 * "this particular photo has no detectable face".
 */
export async function runFaceSelfTest(): Promise<FaceSelfTestResult> {
  const res = await fetch(`${import.meta.env.BASE_URL}selftest-face.png`);
  if (!res.ok) throw new Error(`self-test asset missing (HTTP ${res.status})`);
  const bitmap = await createImageBitmap(await res.blob());
  try {
    const frame: DetectFrame = {
      crop: { x: 0, y: 0, w: 1, h: 1 },
      rotation: 0,
      flipH: false,
      flipV: false,
    };
    const face = await detectFaceData(bitmap, frame, bitmap.width, bitmap.height);
    return face
      ? { ok: true, detail: 'Model works — the issue is this photo.' }
      : { ok: false, detail: 'Model broken on this device.' };
  } finally {
    bitmap.close();
  }
}
