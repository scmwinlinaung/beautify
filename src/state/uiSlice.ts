import type { BrushType, ModelLoadState, ToolId } from './types';
import type { SetStore } from './store';
import { webgl2Available } from '../lib/gl/support';

export type RetouchTab = 'face' | 'details' | 'skin' | 'makeup' | 'brush';

export interface ToastInfo {
  id: number;
  message: string;
  kind: 'info' | 'error';
}

export interface UiSlice {
  screen: 'home' | 'editor';
  activeTool: ToolId | null;
  compareHold: boolean;
  /** Face landmarker model load lifecycle. */
  faceModel: ModelLoadState;
  /** Segmentation model load lifecycle. */
  segModel: ModelLoadState;
  /** Bumped on import/crop-apply/rotate/flip — triggers face + seg re-detection. */
  geometryVersion: number;
  toast: ToastInfo | null;
  /** Probed once at boot — false shows the capability banner and gates imports. */
  glSupported: boolean;
  glFailed: boolean;
  /** Why GL init failed (shader log etc.) — shown in the fallback for diagnosis. */
  glError: string | null;
  exportOpen: boolean;
  /** Active tab inside the retouch panel; 'brush' enables canvas painting. */
  retouchTab: RetouchTab;
  /** Manual brush settings (session-only, not part of image state). */
  brushType: BrushType;
  /** 0..1 diameter fraction of display width. */
  brushSize: number;
  /** 0..1 stamp strength. */
  brushStrength: number;
  /** Index into the combined paint palette. */
  brushColor: number;

  setScreen(screen: 'home' | 'editor'): void;
  openTool(tool: ToolId): void;
  closeTool(): void;
  setRetouchTab(tab: RetouchTab): void;
  setBrushType(type: BrushType): void;
  setBrushSize(size: number): void;
  setBrushStrength(strength: number): void;
  setBrushColor(i: number): void;
  setCompareHold(hold: boolean): void;
  setFaceModel(s: ModelLoadState): void;
  setSegModel(s: ModelLoadState): void;
  bumpGeometry(): void;
  showToast(message: string, kind?: 'info' | 'error'): void;
  dismissToast(id: number): void;
  setGlFailed(failed: boolean): void;
  setGlError(error: string | null): void;
  setExportOpen(open: boolean): void;
}

let toastSeq = 0;

export const uiSlice = (set: SetStore): UiSlice => ({
  screen: 'home',
  activeTool: null,
  compareHold: false,
  faceModel: 'idle',
  segModel: 'idle',
  geometryVersion: 0,
  toast: null,
  glSupported: webgl2Available(),
  glFailed: false,
  glError: null,
  exportOpen: false,
  retouchTab: 'face',
  brushType: 'smooth',
  brushSize: 0.14,
  brushStrength: 0.7,
  brushColor: 0,

  setScreen: (screen) => set({ screen }),
  openTool: (tool) => set({ activeTool: tool }),
  closeTool: () => set({ activeTool: null, retouchTab: 'face' }),
  setRetouchTab: (retouchTab) => set({ retouchTab }),
  setBrushType: (brushType) => set({ brushType }),
  setBrushSize: (brushSize) => set({ brushSize }),
  setBrushStrength: (brushStrength) => set({ brushStrength }),
  setBrushColor: (brushColor) => set({ brushColor }),
  setCompareHold: (hold) => set({ compareHold: hold }),
  setFaceModel: (s) => set({ faceModel: s }),
  setSegModel: (s) => set({ segModel: s }),
  bumpGeometry: () => set((st) => ({ geometryVersion: st.geometryVersion + 1 })),
  showToast: (message, kind = 'info') => set({ toast: { id: ++toastSeq, message, kind } }),
  dismissToast: (id) => set((st) => (st.toast?.id === id ? { toast: null } : {})),
  setGlFailed: (glFailed) => set({ glFailed }),
  setGlError: (glError) => set({ glError }),
  setExportOpen: (exportOpen) => set({ exportOpen }),
});
