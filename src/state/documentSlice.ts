import { decodeFile, WORKING_CAP } from '../lib/image/decode';
import type { Store } from './store';

export interface DocumentSlice {
  bitmap: ImageBitmap | null;
  /** Working dims (may be capped down from the source). */
  width: number;
  height: number;
  status: 'empty' | 'decoding' | 'ready' | 'error';
  /** null until face detection has run at least once. */
  faceDetected: boolean | null;
  /** null until subject segmentation has run at least once. */
  subjectDetected: boolean | null;

  importFile(file: File): Promise<void>;
  /** Opens the editor with an already-decoded bitmap (camera capture path). */
  importBitmap(bitmap: ImageBitmap): void;
  closeDocument(): void;
  setFaceDetected(detected: boolean): void;
  setSubjectDetected(detected: boolean): void;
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
      screen: 'editor',
      activeTool: null,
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
      screen: 'home',
      activeTool: null,
    });
  },

  setFaceDetected: (detected) => set({ faceDetected: detected }),
  setSubjectDetected: (detected) => set({ subjectDetected: detected }),
});
