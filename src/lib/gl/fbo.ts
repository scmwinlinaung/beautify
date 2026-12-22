export interface FBO {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  width: number;
  height: number;
}

export type FBOFormat = 'rgba8' | 'rg16f';

function formatSpec(gl: WebGL2RenderingContext, fmt: FBOFormat) {
  return fmt === 'rg16f'
    ? { internal: gl.RG16F, format: gl.RG, type: gl.HALF_FLOAT }
    : { internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE };
}

export function createFBO(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  fmt: FBOFormat = 'rgba8',
): FBO {
  const spec = formatSpec(gl, fmt);
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, spec.internal, width, height, 0, spec.format, spec.type, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  return { tex, fbo, width, height };
}

export function deleteFBO(gl: WebGL2RenderingContext, fbo: FBO) {
  gl.deleteTexture(fbo.tex);
  gl.deleteFramebuffer(fbo.fbo);
}

/**
 * Recycles full-screen intermediate surfaces keyed by role. Re-creates the
 * underlying FBO only when the target size changes (resize / export).
 */
export class FboSet {
  private map = new Map<string, FBO>();

  get(gl: WebGL2RenderingContext, role: string, width: number, height: number, fmt?: FBOFormat): FBO {
    const existing = this.map.get(role);
    if (existing && existing.width === width && existing.height === height) return existing;
    if (existing) deleteFBO(gl, existing);
    const fbo = createFBO(gl, width, height, fmt);
    this.map.set(role, fbo);
    return fbo;
  }

  dispose(gl: WebGL2RenderingContext) {
    for (const fbo of this.map.values()) deleteFBO(gl, fbo);
    this.map.clear();
  }

  /** Clear tracking without GL deletes (after a context loss all objects are dead). */
  reset() {
    this.map.clear();
  }
}
