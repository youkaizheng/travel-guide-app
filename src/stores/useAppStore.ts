import { create } from 'zustand';

interface AppState {
  transitionDirection: 'forward' | 'backward';
  setTransitionDirection: (direction: 'forward' | 'backward') => void;
}

export const useAppStore = create<AppState>((set) => ({
  transitionDirection: 'forward',
  setTransitionDirection: (direction) => set({ transitionDirection: direction }),
}));
