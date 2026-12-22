import { DEFAULT_EDIT_STATE, type EditState } from './types';
import type { Store } from './store';

const HISTORY_CAP = 50;

export interface EditSlice {
  state: EditState;
  past: EditState[];
  future: EditState[];
  /** >0 while a gesture is live — drives half-res interactive rendering. */
  gestureDepth: number;

  /** Call on pointer-down of a gesture (slider drag, crop move). */
  beginEdit(): void;
  /** Call on pointer-up — commits one history entry if the gesture changed anything. */
  endEdit(): void;
  /** Discrete action (filter pick, rotate, …) — commits immediately. */
  applyEdit(recipe: (s: EditState) => EditState): void;
  /** Mutate without history (live slider drag between begin/end). */
  setEditDirect(recipe: (s: EditState) => EditState): void;
  undo(): void;
  redo(): void;
}

export const editSlice = (
  set: (partial: Partial<Store>) => void,
  get: () => Store,
): EditSlice => {
  let gestureBefore: EditState | null = null;

  return {
    state: DEFAULT_EDIT_STATE,
    past: [],
    future: [],
    gestureDepth: 0,

    beginEdit: () => {
      gestureBefore = get().state;
      set({ gestureDepth: get().gestureDepth + 1 });
    },

    endEdit: () => {
      const before = gestureBefore;
      gestureBefore = null;
      set({ gestureDepth: Math.max(0, get().gestureDepth - 1) });
      const current = get().state;
      if (!before || before === current) return;
      set({
        past: [...get().past.slice(-HISTORY_CAP + 1), before],
        future: [],
      });
    },

    applyEdit: (recipe) => {
      const before = get().state;
      const next = recipe(before);
      if (next === before) return;
      set({
        state: next,
        past: [...get().past.slice(-HISTORY_CAP + 1), before],
        future: [],
      });
    },

    setEditDirect: (recipe) => {
      set({ state: recipe(get().state) });
    },

    undo: () => {
      const { past, future, state } = get();
      if (past.length === 0) return;
      const prev = past[past.length - 1];
      set({
        state: prev,
        past: past.slice(0, -1),
        future: [...future.slice(-HISTORY_CAP + 1), state],
      });
    },

    redo: () => {
      const { past, future, state } = get();
      if (future.length === 0) return;
      const next = future[future.length - 1];
      set({
        state: next,
        future: future.slice(0, -1),
        past: [...past.slice(-HISTORY_CAP + 1), state],
      });
    },
  };
};
