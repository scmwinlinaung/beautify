import type { CropRect, Rotation } from '../../state/types';

export const MIN_CROP_FRACTION = 0.1;

/** Clamp a crop rect to bounds with a minimum size (fraction of the frame). */
export function clampCropRect(rect: CropRect): CropRect {
  const minW = MIN_CROP_FRACTION;
  const minH = MIN_CROP_FRACTION;
  const w = Math.min(1, Math.max(minW, rect.w));
  const h = Math.min(1, Math.max(minH, rect.h));
  const x = Math.min(1 - w, Math.max(0, rect.x));
  const y = Math.min(1 - h, Math.max(0, rect.y));
  return { x, y, w, h };
}

/**
 * Fit the crop rect to a display aspect ratio (w/h in displayed pixels),
 * keeping the rect center. Rotation by 90/270 swaps the displayed aspect.
 */
export function fitAspectCrop(
  rect: CropRect,
  displayAspect: number,
  srcW: number,
  srcH: number,
  rotation: Rotation,
): CropRect {
  const aspect = rotation === 90 || rotation === 270 ? 1 / displayAspect : displayAspect;
  // Want (wNorm * srcW) / (hNorm * srcH) = aspect, maximized inside [0,1]².
  const a = aspect * (srcH / srcW); // wNorm / hNorm in normalized units
  let wNorm: number;
  let hNorm: number;
  if (a >= 1) {
    wNorm = 1;
    hNorm = 1 / a;
  } else {
    wNorm = a;
    hNorm = 1;
  }
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  return clampCropRect({ x: cx - wNorm / 2, y: cy - hNorm / 2, w: wNorm, h: hNorm });
}

/** Rotate the crop rect with the content so the same visual region stays selected. */
export function rotateCropRect(rect: CropRect, from: Rotation, to: Rotation): CropRect {
  const turns = (((to - from) / 90) % 4 + 4) % 4;
  let r = rect;
  for (let i = 0; i < turns; i++) {
    // One CW turn of content: rect maps to { x: 1-(y+h), y: x, w: h, h: w }
    r = { x: 1 - (r.y + r.h), y: r.x, w: r.h, h: r.w };
  }
  return r;
}

/** Centered square crop rect in pixel-proportional space (filter thumbnails). */
export function centerSquareRect(srcW: number, srcH: number): CropRect {
  const m = Math.min(srcW, srcH);
  const w = m / srcW;
  const h = m / srcH;
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}

export const FULL_FRAME: CropRect = { x: 0, y: 0, w: 1, h: 1 };

/**
 * While the crop tool is open the canvas displays the full frame (with the
 * current rotation/flips); the crop rect is drawn as an overlay. These two
 * functions map the rect between T-space (state) and display space.
 */
export function rectTToDisplay(
  rect: CropRect,
  rotation: Rotation,
  flipH: boolean,
  flipV: boolean,
): CropRect {
  let { x, y, w, h } = rect;
  const turns = rotationIndex(rotation);
  for (let i = 0; i < turns; i++) {
    const nx = 1 - (y + h);
    const ny = x;
    x = nx;
    y = ny;
    const nw = h;
    const nh = w;
    w = nw;
    h = nh;
  }
  if (flipH) x = 1 - x - w;
  if (flipV) y = 1 - y - h;
  return { x, y, w, h };
}

export function rectDisplayToT(
  rect: CropRect,
  rotation: Rotation,
  flipH: boolean,
  flipV: boolean,
): CropRect {
  let { x, y, w, h } = rect;
  if (flipH) x = 1 - x - w;
  if (flipV) y = 1 - y - h;
  const turns = rotationIndex(rotation);
  for (let i = 0; i < turns; i++) {
    const nx = y;
    const ny = 1 - (x + w);
    x = nx;
    y = ny;
    const nw = h;
    const nh = w;
    w = nw;
    h = nh;
  }
  return { x, y, w, h };
}

function rotationIndex(r: Rotation): number {
  return r === 90 ? 1 : r === 180 ? 2 : r === 270 ? 3 : 0;
}
