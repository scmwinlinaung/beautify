import { create } from 'zustand';
import { documentSlice, type DocumentSlice } from './documentSlice';
import { editSlice, type EditSlice } from './editSlice';
import { uiSlice, type UiSlice } from './uiSlice';

export type Store = DocumentSlice & EditSlice & UiSlice;

export type SetStore = (partial: Partial<Store> | ((state: Store) => Partial<Store>)) => void;

export const useStore = create<Store>()((set, get) => ({
  ...documentSlice(set, get),
  ...editSlice(set, get),
  ...uiSlice(set),
}));
