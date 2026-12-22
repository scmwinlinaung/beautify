import type { ModelLoadState, ToolId } from './types';
import type { SetStore } from './store';
import { webgl2Available } from '../lib/gl/support';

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

  setScreen(screen: 'home' | 'editor'): void;
  openTool(tool: ToolId): void;
  closeTool(): void;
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

  setScreen: (screen) => set({ screen }),
  openTool: (tool) => set({ activeTool: tool }),
  closeTool: () => set({ activeTool: null }),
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
