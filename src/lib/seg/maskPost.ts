import type { RawSegMask } from './segmenter';

/**
 * Turns the raw person-confidence mask into a clean alpha matte:
 * soft threshold around the 0.5 decision boundary, then a feathering
 * box-blur (3 separable passes ≈ gaussian). All at the model's own
 * resolution (~256–512px) so it stays a few ms on mid-range phones.
 */
export function postProcessMask(raw: RawSegMask, feather01: number): RawSegMask {
  const { w, h } = raw;
  const out = new Float32Array(raw.data.length);

  // Soft threshold: remap [0.28, 0.72] onto a smoothstep curve.
  for (let i = 0; i < out.length; i++) {
    const t = Math.max(0, Math.min(1, (raw.data[i] - 0.28) / 0.44));
    out[i] = t * t * (3 - 2 * t);
  }

  if (feather01 > 0.001) {
    // Feather radius up to ~2% of the mask's long edge.
    const radius = Math.max(1, Math.round(feather01 * 0.02 * Math.max(w, h)));
    boxBlur(out, w, h, radius);
    boxBlur(out, w, h, radius);
    boxBlur(out, w, h, radius);
  }

  return { data: out, w, h };
}

/** In-place separable box blur on a Float32 channel (edge-clamped). */
function boxBlur(buf: Float32Array, w: number, h: number, radius: number) {
  const tmp = new Float32Array(buf.length);
  const win = radius * 2 + 1;

  // Horizontal
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = buf[row] * (radius + 1);
    for (let x = 1; x <= radius; x++) sum += buf[row + Math.min(x, w - 1)];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / win;
      sum += buf[row + Math.min(x + radius + 1, w - 1)] - buf[row + Math.max(x - radius, 0)];
    }
  }

  // Vertical
  for (let x = 0; x < w; x++) {
    let sum = tmp[x] * (radius + 1);
    for (let y = 1; y <= radius; y++) sum += tmp[Math.min(y, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      buf[y * w + x] = sum / win;
      sum += tmp[Math.min(y + radius + 1, h - 1) * w + x] - tmp[Math.max(y - radius, 0) * w + x];
    }
  }
}
