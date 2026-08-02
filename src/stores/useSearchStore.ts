import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { City } from '../types/city';

interface SearchState {
  selectedCity: City | null;
  searchHistory: City[];
  setSelectedCity: (city: City | null) => void;
  addToHistory: (city: City) => void;
  clearHistory: () => void;
}

export const useSearchStore = create<SearchState>()(
  persist(
    (set) => ({
      selectedCity: null,
      searchHistory: [],
      setSelectedCity: (city) => set({ selectedCity: city }),
      addToHistory: (city) =>
        set((state) => ({
          searchHistory: [
            city,
            ...state.searchHistory.filter((c) => c.id !== city.id),
          ].slice(0, 5),
        })),
      clearHistory: () => set({ searchHistory: [] }),
    }),
    {
      name: 'search-storage',
    }
  )
);
