import type { FaceData } from './landmarks';

/**
 * Rasterizes the skin-retouch mask into a display-aspect canvas (256px wide):
 * eroded face-oval polygon + neck strip, minus eye/mouth protection zones,
 * feathered with a gaussian blur. Sampled with display uv in the skin pass.
 */
export function renderSkinMask(face: FaceData): HTMLCanvasElement {
  const aspect = face.displayW / face.displayH;
  const w = 256;
  const h = Math.max(32, Math.round(w / aspect));
  // Uniform canvas-px-per-display-px scale (same on both axes).
  const s = w / face.displayW;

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

  // Protected zones: eyes + mouth.
  c.globalCompositeOperation = 'destination-out';
  const eyeR = face.eyeWidthPx * 0.6 * s;
  for (const e of [face.eyeA, face.eyeB]) {
    c.beginPath();
    c.ellipse(e[0] * w, e[1] * h, eyeR, eyeR * 0.8, 0, 0, Math.PI * 2);
    c.fill();
  }
  const mw = face.mouthWidthPx * s;
  const mx = ((face.mouthL[0] + face.mouthR[0]) / 2) * w;
  const my = ((face.mouthL[1] + face.mouthR[1]) / 2) * h;
  c.beginPath();
  c.ellipse(mx, my, mw * 0.62, mw * 0.4, 0, 0, Math.PI * 2);
  c.fill();

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oc = out.getContext('2d')!;
  oc.filter = 'blur(6px)';
  oc.drawImage(tmp, 0, 0);
  return out;
}
