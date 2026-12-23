import type { BrushStroke, CropRect, Rotation } from '../../state/types';

/** One CW 90° turn in uv space, y down (matches landmarks.ts turnPoint). */
function turnPoint(p: [number, number]): [number, number] {
  return [1 - p[1], p[0]];
}

/** Inverse of cropUvToDisplay (landmarks.ts): display uv → crop uv. */
export function displayUvToCropUv(
  p: [number, number],
  rotation: Rotation,
  flipH: boolean,
  flipV: boolean,
): [number, number] {
  let q: [number, number] = [flipH ? 1 - p[0] : p[0], flipV ? 1 - p[1] : p[1]];
  const turns = ((((rotation / 90) % 4) + 4) % 4) as number;
  for (let i = 0; i < (4 - turns) % 4; i++) q = turnPoint(q);
  return q;
}

/** Crop uv → source uv (T-space) and back. T = crop.xy + p·crop.zw. */
export function cropUvToT(p: [number, number], crop: CropRect): [number, number] {
  return [crop.x + p[0] * crop.w, crop.y + p[1] * crop.h];
}

export function tToCropUv(t: [number, number], crop: CropRect): [number, number] {
  return [(t[0] - crop.x) / crop.w, (t[1] - crop.y) / crop.h];
}

/** Display-aspect raster grid for brush masks (standalone — no FaceData needed).
 *  Grid px-per-display-px is uniform on both axes, so a stroke of radius
 *  `size*w/2` grid px is round on screen regardless of aspect. */
export function brushGrid(aspect: number, gridW = 512): { w: number; h: number } {
  const w = gridW;
  const h = Math.max(32, Math.round(w / aspect));
  return { w, h };
}

/** Grid-space stroke radius for a stroke of the given size fraction. */
export function stampRadius(sizeFrac: number, gridW: number): number {
  return Math.max(2, (sizeFrac * gridW) / 2);
}

/** Max distance between consecutive stamps: radius/2 keeps the trail solid. */
export function stampSpacing(sizeFrac: number, gridW: number): number {
  return Math.max(1.5, stampRadius(sizeFrac, gridW) / 2);
}

/** Drops captured points closer together than minDist (uv units). */
export function decimate(points: [number, number][], minDistUv: number): [number, number][] {
  if (points.length === 0) return [];
  const out: [number, number][] = [points[0]];
  let last = points[0];
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= minDistUv) {
      out.push(p);
      last = p;
    }
  }
  return out;
}

/** Smooth (R) and spot-blur (B) need the half-res blur chain upstream. */
export function strokesNeedBlur(strokes: BrushStroke[]): boolean {
  return strokes.some((s) => s.type === 'smooth' || s.type === 'blur');
}

/** css color of a stroke's stamps: channel fill for effects, tint for paint. */
function strokeColor(stroke: BrushStroke): string {
  const a = stroke.strength;
  switch (stroke.type) {
    case 'smooth':
      return `rgba(255,0,0,${a})`;
    case 'whiten':
      return `rgba(0,255,0,${a})`;
    case 'blur':
      return `rgba(0,0,255,${a})`;
    case 'paint': {
      const [r, g, b] = stroke.color ?? [1, 0, 0];
      return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
    }
    case 'erase':
      return `rgba(0,0,0,${a})`;
  }
}

/** One soft-edged stamp (core at 55% radius holds full alpha, fading to 0). */
function stamp(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  const grad = ctx.createRadialGradient(x, y, radius * 0.55, x, y, radius);
  grad.addColorStop(0, color);
  grad.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/** Carry for even stamp spacing across successive stampRange calls. */
export interface SpacingState {
  remaining: number;
}

function stampOne(
  canvases: { effects: CanvasRenderingContext2D; paint: CanvasRenderingContext2D },
  stroke: BrushStroke,
  x: number,
  y: number,
  radius: number,
) {
  const color = strokeColor(stroke);
  if (stroke.type === 'erase') {
    stamp(canvases.effects, x, y, radius, color);
    stamp(canvases.paint, x, y, radius, color);
  } else if (stroke.type === 'paint') {
    stamp(canvases.paint, x, y, radius, color);
  } else {
    stamp(canvases.effects, x, y, radius, color);
  }
}

/** Stamps stroke.points[fromIdx..toIdx) into the live canvases, walking each
 *  segment with even spacing carried in `state`. toGrid maps T-space uv →
 *  display-uv grid px through the crop rect and rotation/flips. */
export function stampRange(
  canvases: { effects: CanvasRenderingContext2D; paint: CanvasRenderingContext2D },
  stroke: BrushStroke,
  fromIdx: number,
  toIdx: number,
  state: SpacingState,
  grid: { w: number; h: number },
  crop: CropRect,
  rotation: Rotation,
  flipH: boolean,
  flipV: boolean,
) {
  if (toIdx <= fromIdx) return;
  const spacing = stampSpacing(stroke.size, grid.w);
  const radius = stampRadius(stroke.size, grid.w);
  const toGrid = (t: [number, number]): [number, number] => {
    const [cx, cy] = tToCropUv(t, crop);
    let q: [number, number] = [cx, cy];
    const turns = ((((rotation / 90) % 4) + 4) % 4) as number;
    for (let i = 0; i < turns; i++) q = turnPoint(q);
    q = [flipH ? 1 - q[0] : q[0], flipV ? 1 - q[1] : q[1]];
    return [q[0] * grid.w, q[1] * grid.h];
  };

  const erase = stroke.type === 'erase';
  if (erase) {
    canvases.effects.globalCompositeOperation = 'destination-out';
    canvases.paint.globalCompositeOperation = 'destination-out';
  }

  let a = toGrid(stroke.points[fromIdx] ?? stroke.points[0]);
  if (fromIdx === 0) stampOne(canvases, stroke, a[0], a[1], radius);
  for (let i = fromIdx + 1; i < toIdx; i++) {
    const b = toGrid(stroke.points[i]);
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (dist === 0) continue;
    let t = state.remaining;
    while (t <= dist) {
      stampOne(canvases, stroke, a[0] + ((b[0] - a[0]) * t) / dist, a[1] + ((b[1] - a[1]) * t) / dist, radius);
      t += spacing;
    }
    state.remaining = t - dist;
    a = b;
  }

  if (erase) {
    canvases.effects.globalCompositeOperation = 'source-over';
    canvases.paint.globalCompositeOperation = 'source-over';
  }
}

export interface BrushCanvases {
  effects: HTMLCanvasElement | null;
  paint: HTMLCanvasElement | null;
}

/** Rasterizes the full stroke list into the two canonical mask canvases
 *  (effects: R=smooth G=whiten B=blur; paint: RGB color, A coverage).
 *  Returns nulls when there is nothing to paint. */
export function rasterizeStrokes(
  strokes: BrushStroke[],
  grid: { w: number; h: number },
  crop: CropRect,
  rotation: Rotation,
  flipH: boolean,
  flipV: boolean,
): BrushCanvases {
  if (strokes.length === 0) return { effects: null, paint: null };
  const effects = makeCanvas(grid.w, grid.h);
  const paint = makeCanvas(grid.w, grid.h);
  const canvases = {
    effects: effects.getContext('2d')!,
    paint: paint.getContext('2d')!,
  };
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    stampRange(canvases, stroke, 0, stroke.points.length, { remaining: 0 }, grid, crop, rotation, flipH, flipV);
  }
  return { effects, paint };
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}
