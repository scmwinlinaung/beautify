/**
 * EXIF-aware decode + working-size cap. The working texture is the export
 * resolution; only unusually large sources (> cap long edge) get downscaled.
 */
export const WORKING_CAP = 4096;

export function computeWorkingDims(
  w: number,
  h: number,
  cap = WORKING_CAP,
): { width: number; height: number; scaled: boolean } {
  const m = Math.max(w, h);
  if (m <= cap || m <= 0) return { width: w, height: h, scaled: false };
  const s = cap / m;
  return { width: Math.round(w * s), height: Math.round(h * s), scaled: true };
}

export async function decodeFile(
  file: File,
  cap = WORKING_CAP,
): Promise<{ bitmap: ImageBitmap; width: number; height: number }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // Older Safari: no orientation option / no ImageBitmap from Blob —
    // decode via <img>, which browsers apply EXIF orientation to natively.
    bitmap = await decodeViaImageElement(file);
  }
  const { width, height } = computeWorkingDims(bitmap.width, bitmap.height, cap);
  let out = bitmap;
  if (width !== bitmap.width || height !== bitmap.height) {
    out = await downscaleBitmap(bitmap, width, height);
    bitmap.close();
  }
  return { bitmap: out, width, height };
}

async function decodeViaImageElement(file: File): Promise<ImageBitmap> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await createImageBitmap(img);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function downscaleBitmap(bitmap: ImageBitmap, w: number, h: number): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(bitmap, {
      resizeWidth: w,
      resizeHeight: h,
      resizeQuality: 'high',
    });
  } catch {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, w, h);
    return createImageBitmap(c);
  }
}
