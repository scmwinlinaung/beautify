import { decodeFile, WORKING_CAP } from '../lib/image/decode';
import type { Store } from './store';

export interface DocumentSlice {
  bitmap: ImageBitmap | null;
  /** Working dims (may be capped down from the source). */
  width: number;
  height: number;
  status: 'empty' | 'decoding' | 'ready' | 'error';
  /** null until face detection has run; 'error' when detection threw. */
  faceDetected: boolean | 'error' | null;
  /** null until subject segmentation has run at least once. */
  subjectDetected: boolean | null;
  /** Bumped by retryFaceDetection — re-triggers the detection effect. */
  faceRetry: number;

  importFile(file: File): Promise<void>;
  /** Opens the editor with an already-decoded bitmap (camera capture path). */
  importBitmap(bitmap: ImageBitmap): void;
  closeDocument(): void;
  setFaceDetected(detected: boolean | 'error'): void;
  setSubjectDetected(detected: boolean): void;
  /** Clears the failed state and re-runs detection. */
  retryFaceDetection(): void;
}

export const documentSlice = (
  set: (partial: Partial<Store>) => void,
  get: () => Store,
): DocumentSlice => ({
  bitmap: null,
  width: 0,
  height: 0,
  status: 'empty',
  faceDetected: null,
  subjectDetected: null,
  faceRetry: 0,

  importFile: async (file) => {
    set({ status: 'decoding' });
    try {
      const { bitmap } = await decodeFile(file, WORKING_CAP);
      get().importBitmap(bitmap);
    } catch {
      set({ status: 'error' });
      get().showToast('Could not read that file — try a JPEG or PNG.', 'error');
    }
  },

  importBitmap: (bitmap) => {
    set({
      bitmap,
      width: bitmap.width,
      height: bitmap.height,
      status: 'ready',
      faceDetected: null,
      subjectDetected: null,
      faceRetry: 0,
      screen: 'editor',
      activeTool: null,
      // Brush strokes are image-anchored — never carry them onto a new photo.
      state: { ...get().state, brush: { strokes: [] } },
    });
  },

  closeDocument: () => {
    const { bitmap } = get();
    bitmap?.close();
    set({
      bitmap: null,
      width: 0,
      height: 0,
      status: 'empty',
      faceDetected: null,
      subjectDetected: null,
      faceRetry: 0,
      screen: 'home',
      activeTool: null,
    });
  },

  setFaceDetected: (detected) => set({ faceDetected: detected }),
  setSubjectDetected: (detected) => set({ subjectDetected: detected }),
  retryFaceDetection: () =>
    set({ faceDetected: null, faceRetry: get().faceRetry + 1 }),
});
