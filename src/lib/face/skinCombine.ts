/**
 * Pixel math for the multiclass skin mask (kept free of MediaPipe imports so
 * it stays unit-testable without loading the wasm runtime).
 */

/** selfie_multiclass_256x256 class indices. */
export const CLASS_BODY_SKIN = 2;
export const CLASS_FACE_SKIN = 3;

/**
 * Combined skin confidence per pixel: max of the face-skin and body-skin
 * class masks (a pixel is skin if either class claims it).
 */
export function combineSkin(faceM: Float32Array, bodyM: Float32Array): Float32Array {
  const n = Math.min(faceM.length, bodyM.length);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.max(faceM[i], bodyM[i]);
  return out;
}
