import { describe, expect, it } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { documentSlice } from './documentSlice';
import { editSlice } from './editSlice';
import { uiSlice } from './uiSlice';
import type { Store } from './store';

function makeStore() {
  return createStore<Store>()((set, get) => ({
    ...documentSlice(set, get),
    ...editSlice(set, get),
    ...uiSlice(set),
  }));
}

describe('edit history', () => {
  it('commits one entry per gesture, not per frame', () => {
    const s = makeStore();
    s.getState().beginEdit();
    s.getState().setEditDirect((st) => ({ ...st, adjustments: { ...st.adjustments, brightness: 10 } }));
    s.getState().setEditDirect((st) => ({ ...st, adjustments: { ...st.adjustments, brightness: 30 } }));
    s.getState().endEdit();
    const { past } = s.getState();
    expect(past).toHaveLength(1);
    expect(s.getState().state.adjustments.brightness).toBe(30);
  });

  it('does not commit a gesture that changed nothing', () => {
    const s = makeStore();
    s.getState().beginEdit();
    s.getState().endEdit();
    expect(s.getState().past).toHaveLength(0);
  });

  it('commits discrete actions immediately', () => {
    const s = makeStore();
    s.getState().applyEdit((st) => ({ ...st, rotation: 90 }));
    expect(s.getState().past).toHaveLength(1);
    expect(s.getState().state.rotation).toBe(90);
  });

  it('undo/redo round-trips', () => {
    const s = makeStore();
    s.getState().applyEdit((st) => ({ ...st, rotation: 90 }));
    s.getState().applyEdit((st) => ({ ...st, flipH: true }));
    expect(s.getState().state.flipH).toBe(true);
    s.getState().undo();
    expect(s.getState().state.flipH).toBe(false);
    expect(s.getState().state.rotation).toBe(90);
    s.getState().undo();
    expect(s.getState().state.rotation).toBe(0);
    expect(s.getState().future).toHaveLength(2);
    s.getState().redo();
    expect(s.getState().state.rotation).toBe(90);
  });

  it('clears the redo stack on a new edit', () => {
    const s = makeStore();
    s.getState().applyEdit((st) => ({ ...st, rotation: 90 }));
    s.getState().undo();
    s.getState().applyEdit((st) => ({ ...st, rotation: 180 }));
    expect(s.getState().future).toHaveLength(0);
  });

  it('caps history', () => {
    const s = makeStore();
    for (let i = 0; i < 60; i++) s.getState().applyEdit((st) => ({ ...st, filter: { id: 'p', intensity: i } }));
    expect(s.getState().past.length).toBeLessThanOrEqual(50);
  });
});
