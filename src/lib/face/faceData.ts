import type { FaceData } from './landmarks';

/**
 * Latest face geometry, kept outside the zustand store (large, non-serializable).
 * Rebuilt on every geometry change by useFaceData.
 */
export const faceDataRef: { current: FaceData | null } = { current: null };
