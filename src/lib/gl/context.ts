export interface GLContext {
  gl: WebGL2RenderingContext;
  /** EXT_color_buffer_float — required to render into the RG16F warp field. */
  hasFloatColor: boolean;
}

export function initWebGL2(canvas: HTMLCanvasElement): GLContext | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    premultipliedAlpha: false,
  });
  if (!gl) return null;
  const hasFloatColor = !!gl.getExtension('EXT_color_buffer_float');
  return { gl, hasFloatColor };
}

export function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`Shader compile failed: ${log}`);
  }
  return sh;
}

export function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`Program link failed: ${log}`);
  }
  return prog;
}

/** Program wrapper with cached uniform locations. */
export class Program {
  readonly program: WebGLProgram;
  private gl: WebGL2RenderingContext;
  private locs = new Map<string, WebGLUniformLocation | null>();

  constructor(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string) {
    this.gl = gl;
    this.program = linkProgram(gl, vsSrc, fsSrc);
  }

  u(name: string): WebGLUniformLocation | null {
    let loc = this.locs.get(name);
    if (loc === undefined) {
      loc = this.gl.getUniformLocation(this.program, name);
      this.locs.set(name, loc);
    }
    return loc;
  }

  dispose(gl: WebGL2RenderingContext) {
    gl.deleteProgram(this.program);
  }
}
