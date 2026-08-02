import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { POI } from '../types/poi';
import {
  addUserFavorite,
  fetchUserFavorites,
  removeUserFavorite,
} from '../api/userData';
import { useAuthStore } from './useAuthStore';

interface FavoriteState {
  favorites: POI[];
  syncedUserId: number | null;
  isLoadingFromServer: boolean;
  addFavorite: (poi: POI) => void;
  removeFavorite: (poiId: string) => void;
  isFavorite: (poiId: string) => boolean;
  loadFavoritesFromServer: (
    userId: number,
    force?: boolean,
    signal?: AbortSignal
  ) => Promise<void>;
  clearFavorites: () => void;
}

export const useFavoriteStore = create<FavoriteState>()(
  persist(
    (set, get) => ({
      favorites: [],
      syncedUserId: null,
      isLoadingFromServer: false,

      addFavorite: (poi) => {
        if (get().favorites.some((favorite) => favorite.id === poi.id)) return;
        set((state) => ({ favorites: [...state.favorites, poi] }));

        const userId = useAuthStore.getState().userId;
        if (!userId) return;
        addUserFavorite(userId, poi).catch(async (error) => {
          console.error('[FavoriteStore] 添加收藏同步失败:', error);
          try {
            const serverFavorites = await fetchUserFavorites(userId);
            set({ favorites: serverFavorites, syncedUserId: userId });
          } catch {
            // 保留乐观更新，等待下一次联网同步。
          }
        });
      },

      removeFavorite: (poiId) => {
        set((state) => ({
          favorites: state.favorites.filter((favorite) => favorite.id !== poiId),
        }));

        const userId = useAuthStore.getState().userId;
        if (!userId) return;
        removeUserFavorite(userId, poiId).catch(async (error) => {
          console.error('[FavoriteStore] 删除收藏同步失败:', error);
          try {
            const serverFavorites = await fetchUserFavorites(userId);
            set({ favorites: serverFavorites, syncedUserId: userId });
          } catch {
            // 保留本地状态，等待下一次联网同步。
          }
        });
      },

      isFavorite: (poiId) => get().favorites.some((favorite) => favorite.id === poiId),

      loadFavoritesFromServer: async (userId, force, signal) => {
        if (get().isLoadingFromServer && !force) return;
        if (signal?.aborted) return;
        set({ isLoadingFromServer: true });
        try {
          const serverFavorites = await fetchUserFavorites(userId, signal);
          if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
          set({
            favorites: serverFavorites,
            syncedUserId: userId,
            isLoadingFromServer: false,
          });
        } catch (error) {
          set({ isLoadingFromServer: false });
          if (error instanceof DOMException && error.name === 'AbortError') return;
          console.error('[FavoriteStore] 从服务端加载收藏失败:', error);
          throw error;
        }
      },

      clearFavorites: () =>
        set({ favorites: [], syncedUserId: null, isLoadingFromServer: false }),
    }),
    {
      name: 'favorite-storage',
      partialize: (state) => ({
        favorites: state.favorites,
        syncedUserId: state.syncedUserId,
      }),
    }
  )
);
