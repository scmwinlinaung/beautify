import type { FaceData } from './landmarks';
import type { SkinProb } from './skinSeg';

/** Shared 256-wide display-aspect grid the skin/detail masks live on. */
function maskGrid(face: FaceData) {
  const aspect = face.displayW / face.displayH;
  const w = 256;
  const h = Math.max(32, Math.round(w / aspect));
  // Uniform canvas-px-per-display-px scale (same on both axes).
  const s = w / face.displayW;
  return { w, h, s };
}

/** Punches the eye/mouth/teeth protection zones out of `c` (dest-out). */
function punchProtectZones(
  c: CanvasRenderingContext2D,
  face: FaceData,
  w: number,
  h: number,
  s: number,
) {
  c.globalCompositeOperation = 'destination-out';
  const eyeR = face.eyeWidthPx * 0.6 * s;
  for (const e of [face.eyeA, face.eyeB]) {
    c.beginPath();
    c.ellipse(e[0] * w, e[1] * h, eyeR, eyeR * 0.8, 0, 0, Math.PI * 2);
    c.fill();
  }
  const mouth = mouthEllipse(face, w, h, s);
  c.beginPath();
  c.ellipse(mouth.x, mouth.y, mouth.rx, mouth.ry, 0, 0, Math.PI * 2);
  c.fill();
  const teeth = teethEllipse(face, w, h, s);
  c.beginPath();
  c.ellipse(teeth.x, teeth.y, teeth.rx, teeth.ry, 0, 0, Math.PI * 2);
  c.fill();
}

/** Feathers `tmp` into a fresh canvas with the standard 6px blur. */
function featherMask(tmp: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = tmp.width;
  out.height = tmp.height;
  const oc = out.getContext('2d')!;
  oc.filter = 'blur(6px)';
  oc.drawImage(tmp, 0, 0);
  return out;
}

/**
 * Rasterizes the skin-retouch mask into a display-aspect canvas (256px wide):
 * eroded face-oval polygon + neck strip, minus eye/mouth/teeth protection zones,
 * feathered with a gaussian blur. Sampled with display uv in the skin pass.
 */
export function renderSkinMask(face: FaceData): HTMLCanvasElement {
  const { w, h, s } = maskGrid(face);

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const c = tmp.getContext('2d')!;

  // Skin region: oval polygon eroded 0.92 toward its centroid...
  const pts = face.oval.map(([x, y]) => [x * w, y * h] as const);
  let cx = 0;
  let cy = 0;
  for (const [px, py] of pts) {
    cx += px;
    cy += py;
  }
  cx /= pts.length;
  cy /= pts.length;

  c.fillStyle = '#fff';
  c.beginPath();
  pts.forEach(([px, py], i) => {
    const x = cx + (px - cx) * 0.92;
    const y = cy + (py - cy) * 0.92;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  });
  c.closePath();
  c.fill();

  // ...plus a neck strip below the chin (heuristic, feather hides the seam).
  const chinX = face.chin[0] * w;
  const chinY = face.chin[1] * h;
  const neckW = face.faceWidthPx * s * 0.72;
  const neckH = face.faceHeightPx * s * 0.38;
  c.fillRect(chinX - neckW / 2, chinY, neckW, Math.min(neckH, h - chinY));

  // Protected zones: eyes + mouth + teeth (smoothing must never soften them).
  punchProtectZones(c, face, w, h, s);
  return featherMask(tmp);
}

/**
 * AI-refined skin mask from the open-source multiclass selfie model: the
 * per-pixel face-skin/body-skin confidence becomes the mask alpha (soft
 * probabilities feather themselves), then the same eye/mouth/teeth zones
 * are punched out. Fallback stays the geometric renderSkinMask.
 */
export function refineSkinMask(skin: SkinProb, face: FaceData): HTMLCanvasElement {
  const { w, h, s } = maskGrid(face);

  // Model output is a square 256×256 grid of the squeezed crop — restretch
  // it onto the display-aspect grid, confidence as alpha.
  const prob = document.createElement('canvas');
  prob.width = skin.w;
  prob.height = skin.h;
  const pc = prob.getContext('2d')!;
  const img = pc.createImageData(skin.w, skin.h);
  for (let i = 0; i < skin.data.length; i++) {
    // Opaque white RGB (premultiplication-safe) with the skin confidence in
    // alpha — the skin pass samples the alpha channel.
    img.data[i * 4] = 255;
    img.data[i * 4 + 1] = 255;
    img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, skin.data[i])) * 255);
  }
  pc.putImageData(img, 0, 0);

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const c = tmp.getContext('2d')!;
  c.drawImage(prob, 0, 0, w, h);

  punchProtectZones(c, face, w, h, s);
  return featherMask(tmp);
}

/**
 * Detail mask on the same grid — R channel = teeth zone (whitening),
 * G channel = under-eye zones (dark-circle fix). Applied in the skin pass.
 */
export function renderDetailMask(face: FaceData): HTMLCanvasElement {
  const { w, h, s } = maskGrid(face);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;

  // Teeth: red channel.
  const t = teethEllipse(face, w, h, s);
  c.fillStyle = '#f00';
  c.beginPath();
  c.ellipse(t.x, t.y, t.rx, t.ry, 0, 0, Math.PI * 2);
  c.fill();

  // Dark circles: green channel, small ellipses just below each eye.
  c.fillStyle = '#0f0';
  const dy = face.faceHeightPx * 0.09 * s;
  const r = face.eyeWidthPx * 0.72 * s;
  for (const e of [face.eyeA, face.eyeB]) {
    c.beginPath();
    c.ellipse(e[0] * w, e[1] * h + dy, r, r * 0.55, 0, 0, Math.PI * 2);
    c.fill();
  }

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oc = out.getContext('2d')!;
  oc.filter = 'blur(3px)';
  oc.drawImage(canvas, 0, 0);
  return out;
}

function mouthEllipse(face: FaceData, w: number, h: number, s: number) {
  return {
    x: ((face.mouthL[0] + face.mouthR[0]) / 2) * w,
    y: ((face.mouthL[1] + face.mouthR[1]) / 2) * h,
    rx: face.mouthWidthPx * 0.62 * s,
    ry: face.mouthWidthPx * 0.4 * s,
  };
}

function teethEllipse(face: FaceData, w: number, h: number, s: number) {
  const mx = ((face.mouthL[0] + face.mouthR[0]) / 2) * w;
  const my = ((face.lipTop[1] + face.lipBottom[1]) / 2) * h;
  const rx = face.mouthWidthPx * 0.46 * s;
  const lipGap = Math.abs(face.lipBottom[1] - face.lipTop[1]) * h;
  return { x: mx, y: my, rx, ry: Math.max(lipGap * 0.75, face.mouthWidthPx * 0.16 * s) };
}
