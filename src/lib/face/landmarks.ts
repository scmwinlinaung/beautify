import type { EditState, CropRect, Rotation } from '../../state/types';
import type { WarpParams } from '../gl/renderer';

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
 * Detects the face on a ≤640px snapshot of the crop region (unrotated) and maps
 * all landmarks into display uv. Returns null when no face is present.
 */
export async function detectFaceData(
  bitmap: ImageBitmap,
  state: EditState,
  srcW: number,
  srcH: number,
): Promise<FaceDetection> {
  const { loadFaceLandmarker } = await import('./faceLandmarker');
  const landmarker = await loadFaceLandmarker();

  const crop = clampCrop(state.crop);
  const cw = Math.max(1, Math.round(crop.w * srcW));
  const ch = Math.max(1, Math.round(crop.h * srcH));
  const scale = Math.min(1, 640 / Math.max(cw, ch));
  const dw = Math.max(32, Math.round(cw * scale));
  const dh = Math.max(32, Math.round(ch * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(
    bitmap,
    Math.round(crop.x * srcW),
    Math.round(crop.y * srcH),
    Math.round(crop.w * srcW),
    Math.round(crop.h * srcH),
    0,
    0,
    dw,
    dh,
  );

  const result = landmarker.detect(canvas);
  const lms: Landmark[] | undefined = result.faceLandmarks?.[0];
  if (!lms || lms.length === 0) return null;

  // Landmarks are normalized to the detection canvas; normalize to crop uv
  // (canvas is the full crop region, drawn 1:1 scaled).
  const toCropUv = (i: number): [number, number] => [lms[i].x, lms[i].y];
  // Display px == crop px in magnitude (rotation/flips preserve length).
  const rot = state.rotation;
  const displayW = rot === 90 || rot === 270 ? ch : cw;
  const displayH = rot === 90 || rot === 270 ? cw : ch;

  const distPx = (a: [number, number], b: [number, number]) =>
    Math.hypot((a[0] - b[0]) * cw, (a[1] - b[1]) * ch);

  const map = (i: number) => cropUvToDisplay(toCropUv(i), rot, state.flipH, state.flipV);
  const oval = FACE_OVAL.map((i) => map(i));

  const avg = (idx: number[]) => {
    let x = 0;
    let y = 0;
    for (const i of idx) {
      x += lms[i].x;
      y += lms[i].y;
    }
    return cropUvToDisplay([x / idx.length, y / idx.length], rot, state.flipH, state.flipV);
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
 */
export function buildWarpParams(
  face: FaceData,
  slim01: number,
  eye01: number,
): WarpParams {
  const aspect = face.displayW / face.displayH;
  const pxToSq = (px: number) => px / face.displayH;
  const toSq = (p: [number, number]): [number, number] => [p[0] * aspect, p[1]];

  const params: WarpParams = { aspect, ctrl: [], eyes: [] };

  if (slim01 > 0.001) {
    const forehead = toSq(face.forehead);
    const chin = toSq(face.chin);
    const vx = chin[0] - forehead[0];
    const vy = chin[1] - forehead[1];
    const vLen2 = vx * vx + vy * vy || 1;
    const radius = 0.16 * pxToSq(face.faceWidthPx);

    // Every other oval point (18 pts) keeps the uniform array within budget.
    for (let i = 0; i < face.oval.length; i += 2) {
      const p = toSq(face.oval[i]);
      const t = Math.max(0, Math.min(1, ((p[0] - forehead[0]) * vx + (p[1] - forehead[1]) * vy) / vLen2));
      // Pull toward the axis: strongest at the jaw, near-zero at the temples.
      const weight = 0.22 + 0.78 * t * t;
      const k = 0.38 * slim01 * weight;
      params.ctrl.push({
        src: face.oval[i],
        delta: [(forehead[0] + vx * t - p[0]) * k, (forehead[1] + vy * t - p[1]) * k],
        radius,
      });
    }
  }

  if (eye01 > 0.001) {
    const r = 1.3 * pxToSq(face.eyeWidthPx);
    for (const center of [face.eyeA, face.eyeB]) {
      params.eyes.push({ center, scale: 1 + 0.22 * eye01, radius: r });
    }
  }

  return params;
}
