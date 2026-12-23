import { initWebGL2, Program } from './context';
import { FboSet, type FBO, type FBOFormat } from './fbo';
import {
  QUAD_VERT,
  BASE_FRAG,
  FILTER_FRAG,
  BLUR_FRAG,
  WARP_FIELD_FRAG,
  WARP_APPLY_FRAG,
  SKIN_FRAG,
  MAKEUP_FRAG,
  BRUSH_FRAG,
  COMPOSITE_FRAG,
  COPY_FRAG,
  FX_EXTRACT_FRAG,
} from './shaders';
import {
  getBaseUniforms,
  getFilterUniforms,
  getCompositeUniforms,
  blurSigmaPx,
  LIP_COLORS,
  BLUSH_COLORS,
  type Uniforms,
} from '../params';
import type { EditState } from '../../state/types';
import type { FilterRecipe } from '../filters';
import type { EffectRecipe } from '../effects';
import type { BackgroundDef } from '../backgrounds';

export interface WarpParams {
  /** Display uv aspect (w/h). Radius/delta math happens in square space (uv.x * aspect). */
  aspect: number;
  /** Face-slim translation control points; coords in display uv, y measured from the top.
   *  delta + radius are square-space units (one unit = displayH px). */
  ctrl: { src: [number, number]; delta: [number, number]; radius: number }[];
  /** Eye magnify points, same coord convention. */
  eyes: { center: [number, number]; scale: number; radius: number }[];
}

export interface RenderInput {
  state: EditState;
  filterRecipe: FilterRecipe | null;
  effectRecipe: EffectRecipe | null;
  background: BackgroundDef | null;
}

const INT_UNIFORMS = new Set(['u_rot']);
const WARP_FIELD_SIZE = 160;
/** Max face-warp control points — keep in sync with warpField.frag.glsl.
 *  40 stays within the guaranteed gl_MaxFragmentUniformVectors budget. */
export const MAX_CTRL = 40;
/** RGBA8 warp-field encode range (uv units). Without EXT_color_buffer_float
 *  the field stores disp/scale*0.5+0.5; scale keeps 1 LSB ≈ 0.6 px at 1200px
 *  instead of ~9 px. Must match u_scale in warpField/warpApply. */
export const WARP_FIELD_SCALE = 0.06;
const COMPARE_SPEED = 0.14; // fraction per frame — ~150ms at 60fps

/**
 * WebGL2 render pipeline. Pass graph with collapse:
 *   base (crop+adjustments) → filter → warp (face slim/eyes) → skin (blur+combine)
 *   → composite (cutout bg + compare) → screen / offscreen buffer.
 * Event-driven: renders only on requestRender(); compare animates briefly.
 */
export class Renderer {
  readonly gl: WebGL2RenderingContext;
  readonly hasFloatColor: boolean;

  private canvas: HTMLCanvasElement;
  private progs!: Record<string, Program>;
  private vao: WebGLVertexArrayObject | null = null;

  private sourceTex: WebGLTexture | null = null;
  private sourceBitmap: ImageBitmap | null = null;
  private srcW = 0;
  private srcH = 0;
  private blackTex: WebGLTexture;

  private skinMaskTex: WebGLTexture | null = null;
  private skinMaskSrc: TexImageSource | null = null;
  private detailMaskTex: WebGLTexture | null = null;
  private detailMaskSrc: TexImageSource | null = null;
  private makeupMaskTex: WebGLTexture | null = null;
  private makeupMaskSrc: TexImageSource | null = null;
  /** Manual brush layers: effects (r=smooth g=whiten b=blur) + paint (rgb, a). */
  private brushEffectsTex: WebGLTexture | null = null;
  private brushEffectsSrc: TexImageSource | null = null;
  private brushPaintTex: WebGLTexture | null = null;
  private brushPaintSrc: TexImageSource | null = null;
  private brushNeedsBlur = false;
  private brushDims: [number, number] = [0, 0];
  private segMaskTex: WebGLTexture | null = null;
  private segMaskData: { data: Float32Array; w: number; h: number } | null = null;
  private warpParams: WarpParams | null = null;
  private warpFieldFbo: FBO | null = null;

  private fbos = new FboSet();
  private input: RenderInput | null = null;
  private compareValue = 0;
  private compareTarget = 0;
  private comparing = false;
  private interactive = false;
  private raf = 0;
  private lost = false;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    const ctx = initWebGL2(canvas);
    if (!ctx) throw new Error('WebGL2 unavailable');
    this.canvas = canvas;
    this.gl = ctx.gl;
    this.hasFloatColor = ctx.hasFloatColor;

    this.gl.pixelStorei(this.gl.UNPACK_FLIP_Y_WEBGL, true);
    this.blackTex = this.makeTex();
    this.gl.texImage2D(
      this.gl.TEXTURE_2D,
      0,
      this.gl.RGBA8,
      1,
      1,
      0,
      this.gl.RGBA,
      this.gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 255]),
    );

    this.buildPrograms();
    this.setupQuad();

    canvas.addEventListener('webglcontextlost', this.handleLost);
    canvas.addEventListener('webglcontextrestored', this.handleRestored);
  }

  private buildPrograms() {
    const g = this.gl;
    const old = this.progs;
    if (old) for (const p of Object.values(old)) p.dispose(g);
    this.progs = {
      base: new Program(g, QUAD_VERT, BASE_FRAG),
      filter: new Program(g, QUAD_VERT, FILTER_FRAG),
      blur: new Program(g, QUAD_VERT, BLUR_FRAG),
      warpField: new Program(g, QUAD_VERT, WARP_FIELD_FRAG),
      warpApply: new Program(g, QUAD_VERT, WARP_APPLY_FRAG),
      skin: new Program(g, QUAD_VERT, SKIN_FRAG),
      makeup: new Program(g, QUAD_VERT, MAKEUP_FRAG),
      brush: new Program(g, QUAD_VERT, BRUSH_FRAG),
      composite: new Program(g, QUAD_VERT, COMPOSITE_FRAG),
      copy: new Program(g, QUAD_VERT, COPY_FRAG),
      bright: new Program(g, QUAD_VERT, FX_EXTRACT_FRAG),
    };
  }

  private setupQuad() {
    const g = this.gl;
    if (this.vao) g.deleteVertexArray(this.vao);
    this.vao = g.createVertexArray();
    g.bindVertexArray(this.vao);
    const buf = g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER, buf);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    g.bindVertexArray(null);
  }

  private handleLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
    cancelAnimationFrame(this.raf);
  };

  private handleRestored = () => {
    this.lost = false;
    // All GL objects are dead — recreate programs/quad, re-upload everything cached.
    // Context state resets with the context: canvas-source uploads rely on
    // UNPACK_FLIP_Y (set in the constructor), so it must be re-armed or every
    // cached mask comes back vertically mirrored.
    this.gl.pixelStorei(this.gl.UNPACK_FLIP_Y_WEBGL, true);
    this.fbos.reset();
    this.buildPrograms();
    this.setupQuad();
    this.sourceTex = null;
    this.skinMaskTex = null;
    this.detailMaskTex = null;
    this.makeupMaskTex = null;
    this.brushEffectsTex = null;
    this.brushPaintTex = null;
    this.brushDims = [0, 0];
    this.segMaskTex = null;
    this.warpFieldFbo = null;
    if (this.sourceBitmap) this.setSource(this.sourceBitmap);
    if (this.skinMaskSrc) this.uploadSkinMask(this.skinMaskSrc);
    if (this.detailMaskSrc) this.uploadDetailMask(this.detailMaskSrc);
    if (this.makeupMaskSrc) this.uploadMakeupMask(this.makeupMaskSrc);
    if (this.brushEffectsSrc || this.brushPaintSrc) {
      this.setBrushMasks(this.brushEffectsSrc, this.brushPaintSrc, this.brushNeedsBlur);
    }
    if (this.segMaskData) this.uploadSegMask(this.segMaskData.data, this.segMaskData.w, this.segMaskData.h);
    if (this.warpParams) this.updateWarpField(this.warpParams);
    this.requestRender();
  };

  // ---- inputs ----

  setSource(bitmap: ImageBitmap) {
    const g = this.gl;
    if (this.sourceTex) g.deleteTexture(this.sourceTex);
    this.sourceBitmap = bitmap;
    this.srcW = bitmap.width;
    this.srcH = bitmap.height;
    this.sourceTex = this.makeTex();
    // UNPACK_FLIP_Y_WEBGL (set in the constructor) is IGNORED for ImageBitmap
    // sources per spec — canvas/mask uploads honor it, so the source must be
    // flipped explicitly to match the pipeline's v=0-at-bottom convention.
    void createImageBitmap(bitmap, { imageOrientation: 'flipY' })
      .catch(() => bitmap)
      .then((flipped) => {
        if (this.disposed || this.lost) {
          if (flipped !== bitmap) flipped.close();
          return;
        }
        g.bindTexture(g.TEXTURE_2D, this.sourceTex);
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, flipped);
        if (flipped !== bitmap) flipped.close();
        this.requestRender();
      });
    this.requestRender();
  }

  uploadSkinMask(src: TexImageSource) {
    const g = this.gl;
    this.skinMaskSrc = src;
    if (!this.skinMaskTex) this.skinMaskTex = this.makeTex();
    g.bindTexture(g.TEXTURE_2D, this.skinMaskTex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, src);
    this.requestRender();
  }

  clearSkinMask() {
    if (this.skinMaskTex) this.gl.deleteTexture(this.skinMaskTex);
    this.skinMaskTex = null;
    this.skinMaskSrc = null;
    this.requestRender();
  }

  /** Teeth (R) + dark-circle (G) detail mask for the skin pass. */
  uploadDetailMask(src: TexImageSource) {
    const g = this.gl;
    this.detailMaskSrc = src;
    if (!this.detailMaskTex) this.detailMaskTex = this.makeTex();
    g.bindTexture(g.TEXTURE_2D, this.detailMaskTex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, src);
    this.requestRender();
  }

  clearDetailMask() {
    if (this.detailMaskTex) this.gl.deleteTexture(this.detailMaskTex);
    this.detailMaskTex = null;
    this.detailMaskSrc = null;
    this.requestRender();
  }

  /** Lips (R) / blush (G) / brows (B) / eye-zone (A) mask for the makeup pass. */
  uploadMakeupMask(src: TexImageSource) {
    const g = this.gl;
    this.makeupMaskSrc = src;
    if (!this.makeupMaskTex) this.makeupMaskTex = this.makeTex();
    g.bindTexture(g.TEXTURE_2D, this.makeupMaskTex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, src);
    this.requestRender();
  }

  clearMakeupMask() {
    if (this.makeupMaskTex) this.gl.deleteTexture(this.makeupMaskTex);
    this.makeupMaskTex = null;
    this.makeupMaskSrc = null;
    this.requestRender();
  }

  /**
   * Manual brush layers. `effects` carries smooth/whiten/blur in rgb; `paint`
   * carries the user's deposited color. Reuse the allocated textures when the
   * canvas dims are unchanged (live painting re-uploads every frame).
   */
  setBrushMasks(
    effects: TexImageSource | null,
    paint: TexImageSource | null,
    needsBlur: boolean,
  ) {
    const g = this.gl;
    this.brushNeedsBlur = needsBlur;
    const dims: [number, number] | null = effects
      ? [(effects as HTMLCanvasElement).width, (effects as HTMLCanvasElement).height]
      : paint
        ? [(paint as HTMLCanvasElement).width, (paint as HTMLCanvasElement).height]
        : null;
    for (const [slot, src] of [
      ['brushEffects', effects],
      ['brushPaint', paint],
    ] as const) {
      if (!src) {
        const texField = `${slot}Tex` as 'brushEffectsTex' | 'brushPaintTex';
        const srcField = `${slot}Src` as 'brushEffectsSrc' | 'brushPaintSrc';
        if (this[texField]) g.deleteTexture(this[texField]);
        this[texField] = null;
        this[srcField] = null;
        continue;
      }
      const texField = `${slot}Tex` as 'brushEffectsTex' | 'brushPaintTex';
      const srcField = `${slot}Src` as 'brushEffectsSrc' | 'brushPaintSrc';
      if (!this[texField]) this[texField] = this.makeTex();
      g.bindTexture(g.TEXTURE_2D, this[texField]);
      if (dims && this.brushDims[0] === dims[0] && this.brushDims[1] === dims[1]) {
        g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, g.RGBA, g.UNSIGNED_BYTE, src);
      } else {
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, src);
      }
      this[srcField] = src;
    }
    this.brushDims = dims ?? [0, 0];
    this.requestRender();
  }

  clearBrushMasks() {
    const g = this.gl;
    if (this.brushEffectsTex) g.deleteTexture(this.brushEffectsTex);
    if (this.brushPaintTex) g.deleteTexture(this.brushPaintTex);
    this.brushEffectsTex = null;
    this.brushPaintTex = null;
    this.brushEffectsSrc = null;
    this.brushPaintSrc = null;
    this.brushNeedsBlur = false;
    this.brushDims = [0, 0];
    this.requestRender();
  }

  uploadSegMask(data: Float32Array, w: number, h: number) {
    const g = this.gl;
    this.segMaskData = { data, w, h };
    // ArrayBufferView uploads ignore UNPACK_FLIP_Y_WEBGL, but MediaPipe rows
    // run top-down while the texture convention is v=0-at-bottom — flip rows.
    const bytes = new Uint8Array(data.length);
    for (let y = 0; y < h; y++) {
      const srcRow = y * w;
      const dstRow = (h - 1 - y) * w;
      for (let x = 0; x < w; x++) {
        bytes[dstRow + x] = Math.max(0, Math.min(255, data[srcRow + x] * 255));
      }
    }
    if (!this.segMaskTex) this.segMaskTex = this.makeTex();
    g.bindTexture(g.TEXTURE_2D, this.segMaskTex);
    g.texImage2D(g.TEXTURE_2D, 0, g.R8, w, h, 0, g.RED, g.UNSIGNED_BYTE, bytes);
    this.requestRender();
  }

  clearSegMask() {
    if (this.segMaskTex) this.gl.deleteTexture(this.segMaskTex);
    this.segMaskTex = null;
    this.segMaskData = null;
    this.requestRender();
  }

  /** Rebuilds the low-res displacement field texture from warp control points. */
  updateWarpField(params: WarpParams | null) {
    this.warpParams = params;
    const g = this.gl;
    if (this.warpFieldFbo) {
      // Recreate below only when params change — clear first.
      if (!params) {
        this.clearWarpField();
        return;
      }
    }
    if (!params || (params.ctrl.length === 0 && params.eyes.length === 0)) {
      this.clearWarpField();
      return;
    }

    const fmt: FBOFormat = this.hasFloatColor ? 'rg16f' : 'rgba8';
    this.warpFieldFbo = this.fbos.get(g, 'warpField', WARP_FIELD_SIZE, WARP_FIELD_SIZE, fmt);

    const n = Math.min(params.ctrl.length, MAX_CTRL);
    const src = new Float32Array(MAX_CTRL * 2);
    const delta = new Float32Array(MAX_CTRL * 2);
    const radius = new Float32Array(MAX_CTRL);
    for (let i = 0; i < n; i++) {
      const c = params.ctrl[i];
      // CPU coords are y-from-top; GL uv is y-up.
      src[i * 2] = c.src[0];
      src[i * 2 + 1] = 1 - c.src[1];
      delta[i * 2] = c.delta[0];
      delta[i * 2 + 1] = -c.delta[1];
      radius[i] = c.radius;
    }
    const eyes = params.eyes.slice(0, 2);
    const eyeC = new Float32Array(4);
    const eyeScale = new Float32Array(2);
    const eyeR = new Float32Array(2);
    eyes.forEach((e, i) => {
      eyeC[i * 2] = e.center[0];
      eyeC[i * 2 + 1] = 1 - e.center[1];
      eyeScale[i] = e.scale;
      eyeR[i] = e.radius;
    });

    const prog = this.progs.warpField;
    g.bindFramebuffer(g.FRAMEBUFFER, this.warpFieldFbo.fbo);
    g.viewport(0, 0, WARP_FIELD_SIZE, WARP_FIELD_SIZE);
    g.useProgram(prog.program);
    g.bindVertexArray(this.vao);
    g.uniform1f(prog.u('u_aspect'), params.aspect);
    g.uniform1i(prog.u('u_count'), n);
    g.uniform2fv(prog.u('u_src[0]'), src);
    g.uniform2fv(prog.u('u_delta[0]'), delta);
    g.uniform1fv(prog.u('u_radius[0]'), radius);
    g.uniform1i(prog.u('u_eyeCount'), eyes.length);
    if (eyes.length) {
      g.uniform2fv(prog.u('u_eyeC[0]'), eyeC);
      g.uniform1fv(prog.u('u_eyeScale[0]'), eyeScale);
      g.uniform1fv(prog.u('u_eyeR[0]'), eyeR);
    }
    g.uniform1f(prog.u('u_encode'), this.hasFloatColor ? 0 : 1);
    g.uniform1f(prog.u('u_scale'), WARP_FIELD_SCALE);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    this.requestRender();
  }

  private clearWarpField() {
    this.warpParams = null;
    this.requestRender();
  }

  get hasWarpField(): boolean {
    return !!this.warpParams && (this.warpParams.ctrl.length > 0 || this.warpParams.eyes.length > 0);
  }

  get hasSkinMask(): boolean {
    return !!this.skinMaskTex;
  }

  get hasMakeupMask(): boolean {
    return !!this.makeupMaskTex;
  }

  get hasBrushMasks(): boolean {
    return !!this.brushEffectsTex || !!this.brushPaintTex;
  }

  get hasSegMask(): boolean {
    return !!this.segMaskTex;
  }

  // ---- sizing / state ----

  setCanvasSize(cssW: number, cssH: number) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let bw = Math.max(1, Math.round(cssW * dpr));
    let bh = Math.max(1, Math.round(cssH * dpr));
    const cap = 2048;
    const m = Math.min(1, cap / Math.max(bw, bh));
    bw = Math.round(bw * m);
    bh = Math.round(bh * m);
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
      this.requestRender();
    }
  }

  setRenderInput(input: RenderInput) {
    this.input = input;
    this.requestRender();
  }

  /** Half-res intermediates while a gesture is live; full quality when idle. */
  setInteractive(on: boolean) {
    if (this.interactive === on) return;
    this.interactive = on;
    this.requestRender();
  }

  /** Animated press-and-hold compare. */
  setCompare(target: boolean) {
    const t = target ? 1 : 0;
    if (this.compareTarget === t) return;
    this.compareTarget = t;
    if (!this.comparing) {
      this.comparing = true;
      this.stepCompare();
    }
  }

  private stepCompare = () => {
    if (this.disposed || this.lost) {
      this.comparing = false;
      return;
    }
    const d = this.compareTarget - this.compareValue;
    if (Math.abs(d) <= COMPARE_SPEED) {
      this.compareValue = this.compareTarget;
      this.comparing = false;
    } else {
      this.compareValue += Math.sign(d) * COMPARE_SPEED;
      requestAnimationFrame(this.stepCompare);
    }
    this.requestRender();
  };

  requestRender() {
    if (this.raf || this.lost || this.disposed) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.renderNow();
    });
  }

  // ---- pass graph ----

  private drawPass(
    prog: Program,
    target: FBO | null,
    w: number,
    h: number,
    textures: [string, WebGLTexture][],
    uniforms?: Uniforms,
  ) {
    const g = this.gl;
    g.bindFramebuffer(g.FRAMEBUFFER, target ? target.fbo : null);
    g.viewport(0, 0, w, h);
    g.useProgram(prog.program);
    g.bindVertexArray(this.vao);
    textures.forEach(([name, tex], i) => {
      g.activeTexture(g.TEXTURE0 + i);
      g.bindTexture(g.TEXTURE_2D, tex);
      g.uniform1i(prog.u(name), i);
    });
    if (uniforms) this.setUniforms(prog, uniforms);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }

  private setUniforms(prog: Program, uniforms: Uniforms) {
    const g = this.gl;
    for (const [name, v] of Object.entries(uniforms)) {
      const loc = prog.u(name);
      if (!loc) continue;
      if (typeof v === 'number') {
        if (INT_UNIFORMS.has(name)) g.uniform1i(loc, v);
        else g.uniform1f(loc, v);
      } else if (v.length === 2) g.uniform2fv(loc, v);
      else if (v.length === 3) g.uniform3fv(loc, v);
      else g.uniform4fv(loc, v);
    }
  }

  /** Runs base→filter→warp→skin→composite into `finalTarget` (null = canvas). */
  private runGraph(
    fs: FboSet,
    w: number,
    h: number,
    input: RenderInput,
    compare: number,
    finalTarget: FBO | null,
  ): void {
    const g = this.gl;
    if (!this.sourceTex) return;

    const fA = fs.get(g, 'A', w, h);
    this.drawPass(
      this.progs.base,
      fA,
      w,
      h,
      [['u_tex', this.sourceTex]],
      getBaseUniforms(input.state, this.srcW, this.srcH),
    );
    let cur = fA.tex;

    const fi = input.state.filter.intensity / 100;
    if (input.filterRecipe && fi > 0.001) {
      const fB = fs.get(g, 'B', w, h);
      this.drawPass(
        this.progs.filter,
        fB,
        w,
        h,
        [['u_tex', cur]],
        getFilterUniforms(input.filterRecipe, input.state.filter.intensity),
      );
      cur = fB.tex;
    }

    const rt = input.state.retouch;
    const anyWarp =
      rt.slim > 0 ||
      rt.eyeSize > 0 ||
      rt.jaw > 0 ||
      rt.cheek > 0 ||
      rt.chin > 0 ||
      rt.nose > 0 ||
      rt.mouthWidth > 0 ||
      rt.forehead > 0 ||
      rt.smile > 0 ||
      rt.eyeDist > 0 ||
      rt.eyeTilt > 0;
    if (this.hasWarpField && anyWarp && this.warpFieldFbo) {
      const fC = fs.get(g, 'C', w, h);
      this.drawPass(
        this.progs.warpApply,
        fC,
        w,
        h,
        [
          ['u_tex', cur],
          ['u_field', this.warpFieldFbo.tex],
        ],
        { u_encode: this.hasFloatColor ? 0 : 1, u_scale: WARP_FIELD_SCALE },
      );
      cur = fC.tex;
    }
    if (
      this.hasSkinMask &&
      (rt.smoothing > 0 ||
        rt.faceBrightness > 0 ||
        rt.teeth > 0 ||
        rt.darkCircle > 0 ||
        rt.skinTone !== 0 ||
        rt.matte > 0) &&
      this.skinMaskTex
    ) {
      const hw = Math.max(1, Math.round(w / 2));
      const hh = Math.max(1, Math.round(h / 2));
      // Sigma in half-res texels, split across iterations so each pass stays
      // within the 5-tap kernel's valid range (a single pass ghosts at high
      // smoothing). Same sigma-split pattern as the bokeh path below. Matte
      // needs a real blur even at smoothing 0 — u_blur is the de-shine
      // midtone reference.
      const sigma01 = Math.max(rt.smoothing / 100, rt.matte > 0 ? 0.6 : 0);
      const sigmaTex = blurSigmaPx(sigma01, w, h) * (hw / w);
      const iter = Math.max(1, Math.min(4, Math.ceil((sigmaTex / 2) ** 2)));
      const sigmaPer = sigmaTex / Math.sqrt(iter);
      let blurred = cur;
      for (let i = 0; i < iter; i++) {
        const fH1 = fs.get(g, 'blur1', hw, hh);
        const fH2 = fs.get(g, 'blur2', hw, hh);
        this.drawPass(this.progs.blur, fH1, hw, hh, [['u_tex', blurred]], {
          u_dir: [sigmaPer / hw, 0],
        });
        this.drawPass(this.progs.blur, fH2, hw, hh, [['u_tex', fH1.tex]], {
          u_dir: [0, sigmaPer / hh],
        });
        blurred = fH2.tex;
      }
      const fD = fs.get(g, 'D', w, h);
      const skinTextures: [string, WebGLTexture][] = [
        ['u_sharp', cur],
        ['u_blur', blurred],
        ['u_mask', this.skinMaskTex],
      ];
      if (this.detailMaskTex) skinTextures.push(['u_detail', this.detailMaskTex]);
      this.drawPass(this.progs.skin, fD, w, h, skinTextures, {
        u_texel: [1 / w, 1 / h],
        u_smooth: rt.smoothing / 100,
        u_bright: rt.faceBrightness / 100,
        u_teeth: rt.teeth / 100,
        u_dark: rt.darkCircle / 100,
        u_tone: rt.skinTone / 100,
        u_matte: rt.matte / 100,
      });
      cur = fD.tex;
    }

    // Makeup (lips/blush/brows) + eye brighten — after skin so it lands on
    // the smoothed, warped face.
    if (this.hasMakeupMask && this.makeupMaskTex) {
      const anyMakeup =
        rt.lip > 0 || rt.blush > 0 || rt.brow > 0 || rt.eyeBright > 0;
      if (anyMakeup) {
        const fM = fs.get(g, 'M', w, h);
        this.drawPass(
          this.progs.makeup,
          fM,
          w,
          h,
          [
            ['u_tex', cur],
            ['u_mask', this.makeupMaskTex],
          ],
          {
            u_lip: rt.lip / 100,
            u_lipColor: LIP_COLORS[Math.min(rt.lipColor, LIP_COLORS.length - 1)],
            u_blush: rt.blush / 100,
            u_blushColor: BLUSH_COLORS[Math.min(rt.blushColor, BLUSH_COLORS.length - 1)],
            u_brow: rt.brow / 100,
            u_eye: rt.eyeBright / 100,
          },
        );
        cur = fM.tex;
      }
    }

    // Manual brush (finger retouch): after makeup so painted effects land on
    // the fully retouched image. Runs its own fresh half-res blur of the
    // post-makeup texture — the skin block's `blurred` is pre-makeup and often
    // absent entirely (no face / no skin sliders), so it can't be reused here.
    if (this.hasBrushMasks) {
      let brushBlur = this.blackTex;
      if (this.brushNeedsBlur) {
        const bhw = Math.max(1, Math.round(w / 2));
        const bhh = Math.max(1, Math.round(h / 2));
        const sigmaTex = blurSigmaPx(0.6, w, h) * (bhw / w);
        const iter = Math.max(1, Math.min(4, Math.ceil((sigmaTex / 2) ** 2)));
        const sigmaPer = sigmaTex / Math.sqrt(iter);
        let srcTex = cur;
        for (let i = 0; i < iter; i++) {
          const b1 = fs.get(g, 'blur1', bhw, bhh);
          const b2 = fs.get(g, 'blur2', bhw, bhh);
          this.drawPass(this.progs.blur, b1, bhw, bhh, [['u_tex', srcTex]], {
            u_dir: [sigmaPer / bhw, 0],
          });
          this.drawPass(this.progs.blur, b2, bhw, bhh, [['u_tex', b1.tex]], {
            u_dir: [0, sigmaPer / bhh],
          });
          srcTex = b2.tex;
        }
        brushBlur = srcTex;
      }
      const fK = fs.get(g, 'K', w, h);
      this.drawPass(
        this.progs.brush,
        fK,
        w,
        h,
        [
          ['u_tex', cur],
          ['u_fx', this.brushEffectsTex ?? this.blackTex],
          ['u_paint', this.brushPaintTex ?? this.blackTex],
          ['u_blur', brushBlur],
        ],
      );
      cur = fK.tex;
    }

    const maskTex = this.hasSegMask && this.segMaskTex ? this.segMaskTex : this.blackTex;

    // Portrait blur: multi-iteration half-res ping-pong for smooth bokeh
    // (a single 5-tap pass ghosts at the sigma this feature needs).
    const cut = input.state.cutout;
    let bokehTex = this.blackTex;
    if (cut.enabled && !input.background && cut.blur > 0 && this.segMaskTex) {
      const bhw = Math.max(1, Math.round(w / 2));
      const bhh = Math.max(1, Math.round(h / 2));
      const iter = 3;
      const sigma = (0.022 * (cut.blur / 100) * Math.min(w, h)) / Math.sqrt(iter);
      let srcTex = cur;
      for (let i = 0; i < iter; i++) {
        const b1 = fs.get(g, 'bokeh1', bhw, bhh);
        const b2 = fs.get(g, 'bokeh2', bhw, bhh);
        this.drawPass(this.progs.blur, b1, bhw, bhh, [['u_tex', srcTex]], {
          u_dir: [sigma / w, 0],
        });
        this.drawPass(this.progs.blur, b2, bhw, bhh, [['u_tex', b1.tex]], {
          u_dir: [0, sigma / h],
        });
        srcTex = b2.tex;
      }
      bokehTex = srcTex;
    }

    // Bloom: bright-pass extract at quarter res + two blur ping-pongs.
    const fx = input.effectRecipe;
    let bloomTex = this.blackTex;
    const fxT = input.state.effects.intensity / 100;
    if (fx?.bloom && fx.bloom > 0.001 && fxT > 0.001) {
      const qw = Math.max(1, Math.round(w / 4));
      const qh = Math.max(1, Math.round(h / 4));
      const fX1 = fs.get(g, 'fx1', qw, qh);
      this.drawPass(this.progs.bright, fX1, qw, qh, [['u_tex', cur]], { u_threshold: 0.72 });
      const fX2 = fs.get(g, 'fx2', qw, qh);
      const fX3 = fs.get(g, 'fx3', qw, qh);
      let srcTex = fX1.tex;
      for (let i = 0; i < 2; i++) {
        this.drawPass(this.progs.blur, fX2, qw, qh, [['u_tex', srcTex]], { u_dir: [1.2 / w, 0] });
        this.drawPass(this.progs.blur, fX3, qw, qh, [['u_tex', fX2.tex]], { u_dir: [0, 1.2 / h] });
        srcTex = fX3.tex;
      }
      bloomTex = srcTex;
    }

    this.drawPass(
      this.progs.composite,
      finalTarget,
      w,
      h,
      [
        ['u_tex', cur],
        ['u_orig', this.sourceTex],
        ['u_mask', maskTex],
        ['u_bokeh', bokehTex],
        ['u_bloom', bloomTex],
      ],
      getCompositeUniforms(input.state, input.background, compare, this.hasSegMask, fx),
    );
  }

  private renderNow() {
    if (!this.input || !this.sourceTex || this.lost || this.disposed) return;
    const { width, height } = this.canvas;
    if (width === 0 || height === 0) return;
    if (this.interactive && width > 2 && height > 2) {
      // Render the graph at half resolution, then upscale to the canvas.
      const lo = this.fbos.get(
        this.gl,
        'lores',
        Math.ceil(width / 2),
        Math.ceil(height / 2),
      );
      this.runGraph(this.fbos, lo.width, lo.height, this.input, this.compareValue, lo);
      this.drawPass(this.progs.copy, null, width, height, [['u_tex', lo.tex]]);
    } else {
      this.runGraph(this.fbos, width, height, this.input, this.compareValue, null);
    }
  }

  // ---- offscreen rendering (export / thumbnails) ----

  /** Renders at an arbitrary size into a fresh FBO set; returns raw bottom-up RGBA. */
  renderToPixels(
    input: RenderInput,
    outW: number,
    outH: number,
  ): { data: Uint8Array; width: number; height: number } {
    const g = this.gl;
    const w = Math.round(outW);
    const h = Math.round(outH);
    const fs = new FboSet();
    const target = fs.get(g, 'final', w, h);
    try {
      this.runGraph(fs, w, h, input, 0, target);
      const data = new Uint8Array(w * h * 4);
      g.bindFramebuffer(g.FRAMEBUFFER, target.fbo);
      g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, data);
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      return { data, width: w, height: h };
    } finally {
      fs.dispose(g);
    }
  }

  /** Renders at an arbitrary size and draws the upright result to a 2D canvas. */
  renderToCanvas(input: RenderInput, outW: number, outH: number): HTMLCanvasElement {
    const { data, width, height } = this.renderToPixels(input, outW, outH);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(width, height);
    // readPixels rows are bottom-up; flip into the ImageData (top-down).
    const rowBytes = width * 4;
    for (let y = 0; y < height; y++) {
      img.data.set(data.subarray((height - 1 - y) * rowBytes, (height - y) * rowBytes), y * rowBytes);
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  // ---- lifecycle ----

  private makeTex(): WebGLTexture {
    const g = this.gl;
    const tex = g.createTexture()!;
    g.bindTexture(g.TEXTURE_2D, tex);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    return tex;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('webglcontextlost', this.handleLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleRestored);
    const g = this.gl;
    this.fbos.dispose(g);
    for (const p of Object.values(this.progs)) p.dispose(g);
    if (this.sourceTex) g.deleteTexture(this.sourceTex);
    if (this.skinMaskTex) g.deleteTexture(this.skinMaskTex);
    if (this.detailMaskTex) g.deleteTexture(this.detailMaskTex);
    if (this.makeupMaskTex) g.deleteTexture(this.makeupMaskTex);
    if (this.brushEffectsTex) g.deleteTexture(this.brushEffectsTex);
    if (this.brushPaintTex) g.deleteTexture(this.brushPaintTex);
    if (this.segMaskTex) g.deleteTexture(this.segMaskTex);
    g.deleteTexture(this.blackTex);
    if (this.vao) g.deleteVertexArray(this.vao);
  }
}
