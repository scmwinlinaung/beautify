/**
 * Cheap startup probe: can this browser create a WebGL2 context at all?
 * Fails when hardware acceleration is off (Chrome) or the GPU is blocklisted.
 * The probe context is released immediately via WEBGL_lose_context.
 */
export function webgl2Available(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
