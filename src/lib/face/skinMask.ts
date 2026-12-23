import type { FaceData } from './landmarks';
import type { SkinProb } from './skinSeg';

/** Shared 256-wide display-aspect grid the skin/detail masks live on. */
function maskGrid(face: FaceData) {
  return maskGridAt(face, 256);
}

/** Higher-res variant for thin-stroke masks (makeup zones). */
function maskGrid2(face: FaceData) {
  return maskGridAt(face, 512);
}

function maskGridAt(face: FaceData, gridW: number) {
  const aspect = face.displayW / face.displayH;
  const w = gridW;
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

/**
 * Makeup/eye-zone mask on the same grid — R = lips, G = blush, B = brows,
 * A = eye zones (eye brighten). Drawn black-first (eyes) so later channel
 * fills never erase alpha, and each zone keeps its own channel where
 * geometry overlaps.
 */
export function renderMakeupMask(face: FaceData): HTMLCanvasElement {
  // Double the shared grid resolution — zone strokes (brows, lip ring) are
  // thin, and the feather bleed is proportional to canvas px, so 256-wide
  // smears on large photos.
  const { w, h, s } = maskGrid2(face);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;

  // Everything stays inside the (slightly eroded) face oval — blush must
  // never wash onto hair or background.
  const oval: [number, number][] = face.oval.map(([x, y]) => [x * w, y * h] as [number, number]);
  let ox = 0;
  let oy = 0;
  for (const [px, py] of oval) {
    ox += px;
    oy += py;
  }
  ox /= oval.length;
  oy /= oval.length;
  c.save();
  c.beginPath();
  oval.forEach(([px, py], i) => {
    const x = ox + (px - ox) * 0.92;
    const y = oy + (py - oy) * 0.92;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  });
  c.closePath();
  c.clip();

  // Eye zones: alpha-only (black fill, drawn first).
  c.fillStyle = '#000';
  const er = face.eyeWidthPx * 0.8 * s;
  for (const e of [face.eyeA, face.eyeB]) {
    c.beginPath();
    c.ellipse(e[0] * w, e[1] * h, er, er * 0.7, 0, 0, Math.PI * 2);
    c.fill();
  }

  // Brows: blue strokes along the ridge polylines, nudged slightly down —
  // glasses-occluded brows come back sitting a touch high from the detector.
  c.strokeStyle = '#00f';
  c.lineWidth = face.eyeWidthPx * 0.07 * s;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const browDrop = face.eyeWidthPx * 0.06 * s;
  for (const brow of [face.browL, face.browR]) {
    c.beginPath();
    brow.forEach(([x, y], i) => {
      const px = x * w;
      const py = y * h + browDrop;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    });
    c.stroke();
  }

  // Blush: soft radial gradients (color fades to transparent — no disc edge),
  // nudged inward from the cheek landmarks and dropped a touch lower onto the
  // apples of the cheeks.
  const br = face.faceWidthPx * 0.09 * s;
  for (const p of [face.cheekL, face.cheekR]) {
    const bx = ox + (p[0] * w - ox) * 0.78;
    const by = oy + (p[1] * h - oy) * 0.78 + face.faceHeightPx * 0.04 * s;
    const grad = c.createRadialGradient(bx, by, br * 0.1, bx, by, br);
    grad.addColorStop(0, 'rgba(0,255,0,0.9)');
    grad.addColorStop(1, 'rgba(0,255,0,0)');
    c.fillStyle = grad;
    c.beginPath();
    c.ellipse(bx, by, br, br * 0.75, 0, 0, Math.PI * 2);
    c.fill();
  }

  // Lips: red fill of the outer-lip ring, eroded ~5% toward its own
  // centroid so the feathered edge doesn't halo onto surrounding skin.
  let lx = 0;
  let ly = 0;
  for (const [x, y] of face.lipRing) {
    lx += x * w;
    ly += y * h;
  }
  lx /= face.lipRing.length;
  ly /= face.lipRing.length;
  c.fillStyle = '#f00';
  c.beginPath();
  face.lipRing.forEach(([x, y], i) => {
    const px = lx + (x * w - lx) * 0.95;
    const py = ly + (y * h - ly) * 0.95;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  });
  c.closePath();
  c.fill();

  c.restore();

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oc = out.getContext('2d')!;
  oc.filter = 'blur(2px)';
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
