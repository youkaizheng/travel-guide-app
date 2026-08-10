import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Guide, GuidePreferences } from '../types/guide';
import {
  fetchUserGuides,
  upsertUserGuide,
  patchUserGuide,
  deleteUserGuide as apiDeleteUserGuide,
} from '../api/userData';
import { useAuthStore } from './useAuthStore';

/** POI 状态变更的防抖同步定时器 */
let guideSyncTimer: ReturnType<typeof setTimeout> | null = null;

export type PoiStatus = 'pending' | 'completed' | 'skipped';

export interface PoiReview {
  rating: number;
  comment: string;
  reviewedAt: string;
}

export interface TripReview {
  rating: number;
  comment: string;
  reviewedAt: string;
}

// A saved (completed) guide with its statuses/reviews
export interface SavedGuide {
  guide: Guide;
  poiStatuses: Record<string, PoiStatus>;
  poiReviews: Record<string, PoiReview>;
  tripReview: TripReview | null;
  savedAt: string;
  pinned?: boolean;
  updatedAt?: string;
  collaboration?: { ownerUserId: number; role: 'editor' | 'viewer' };
}

interface GuideState {
  preferences: Partial<GuidePreferences>;
  selectedPoiIds: string[];
  generatedGuide: Guide | null;
  isGenerating: boolean;
  poiStatuses: Record<string, PoiStatus>;
  poiReviews: Record<string, PoiReview>;
  tripReview: TripReview | null;
  savedGuides: SavedGuide[];
  /** 标记当前数据属于哪个用户，用于判断是否需要重新加载 */
  syncedUserId: number | null;
  /** 是否正在从服务端加载数据 */
  isLoadingFromServer: boolean;
  // Actions
  setPreferences: (prefs: Partial<GuidePreferences>) => void;
  setSelectedPoiIds: (ids: string[]) => void;
  setGeneratedGuide: (guide: Guide | null) => void;
  setIsGenerating: (isGenerating: boolean) => void;
  setPoiStatus: (poiId: string, status: PoiStatus) => void;
  setPoiReview: (poiId: string, review: PoiReview) => void;
  setTripReview: (review: TripReview | null) => void;
  saveCurrentGuide: () => void;
  loadSavedGuide: (savedGuide: SavedGuide) => void;
  deleteSavedGuide: (guideId: string) => void;
  updateCurrentGuide: (guide: Guide) => void;
  duplicateGuide: (guideId: string) => string | null;
  togglePinnedGuide: (guideId: string) => void;
  resetGuide: () => void;
  // 服务端同步
  loadGuidesFromServer: (userId: number, force?: boolean, signal?: AbortSignal) => Promise<void>;
  clearUserData: () => void;
}

export const useGuideStore = create<GuideState>()(
  persist(
    (set, get) => ({
      preferences: {},
      selectedPoiIds: [],
      generatedGuide: null,
      isGenerating: false,
      poiStatuses: {},
      poiReviews: {},
      tripReview: null,
      savedGuides: [],
      syncedUserId: null,
      isLoadingFromServer: false,
      setPreferences: (prefs) =>
        set((state) => ({
          preferences: { ...state.preferences, ...prefs },
        })),
      setSelectedPoiIds: (ids) => set({ selectedPoiIds: ids }),
      setGeneratedGuide: (guide) =>
        set((state) => {
          if (guide && guide.id !== state.generatedGuide?.id) {
            return {
              generatedGuide: guide,
              poiStatuses: {},
              poiReviews: {},
              tripReview: null,
            };
          }
          return { generatedGuide: guide };
        }),
      setIsGenerating: (isGenerating) => set({ isGenerating }),
      setPoiStatus: (poiId, status) => {
        const state = get();
        const newPoiStatuses = { ...state.poiStatuses, [poiId]: status };

        // 如果当前攻略已保存，同步更新 savedGuides 中的状态
        const updatedSavedGuides = state.generatedGuide
          ? state.savedGuides.map((sg) =>
              sg.guide.id === state.generatedGuide!.id
                ? { ...sg, poiStatuses: { ...sg.poiStatuses, [poiId]: status } }
                : sg
            )
          : state.savedGuides;

        set({ poiStatuses: newPoiStatuses, savedGuides: updatedSavedGuides });

        // 异步同步到服务器（防抖，避免频繁 API 调用）
        const userId = useAuthStore.getState().userId;
        if (userId && state.generatedGuide) {
          const sg = updatedSavedGuides.find((s) => s.guide.id === state.generatedGuide!.id);
          if (sg) {
            if (guideSyncTimer) clearTimeout(guideSyncTimer);
            guideSyncTimer = setTimeout(() => {
              patchUserGuide(userId, sg.guide.id, {
                poiStatuses: { [poiId]: status },
              }).catch((err) =>
                console.error('[GuideStore] 同步POI状态到服务端失败:', err)
              );
            }, 800);
          }
        }
      },
      setPoiReview: (poiId, review) => {
        const state = get();
        const newPoiReviews = { ...state.poiReviews, [poiId]: review };

        // 如果当前攻略已保存，同步更新 savedGuides 中的评价并上传服务器
        const updatedSavedGuides = state.savedGuides.map((sg) => {
          if (sg.guide.id === state.generatedGuide?.id) {
            return { ...sg, poiReviews: { ...sg.poiReviews, [poiId]: review } };
          }
          return sg;
        });

        set({ poiReviews: newPoiReviews, savedGuides: updatedSavedGuides });

        // 异步同步到服务器
        const userId = useAuthStore.getState().userId;
        if (userId && state.generatedGuide) {
          const sg = updatedSavedGuides.find((s) => s.guide.id === state.generatedGuide!.id);
          if (sg) {
            patchUserGuide(userId, sg.guide.id, {
              poiReviews: { [poiId]: review },
            }).catch((err) =>
              console.error('[GuideStore] 同步POI评价到服务端失败:', err)
            );
          }
        }
      },
      setTripReview: (review) => {
        const state = get();

        // 同步更新 savedGuides 中的行程评价
        const updatedSavedGuides = state.generatedGuide
          ? state.savedGuides.map((sg) =>
              sg.guide.id === state.generatedGuide!.id
                ? { ...sg, tripReview: review }
                : sg
            )
          : state.savedGuides;

        set({ tripReview: review, savedGuides: updatedSavedGuides });

        // 异步同步到服务器
        const userId = useAuthStore.getState().userId;
        if (userId && state.generatedGuide) {
          const sg = updatedSavedGuides.find((s) => s.guide.id === state.generatedGuide!.id);
          if (sg) {
            patchUserGuide(userId, sg.guide.id, { tripReview: review }).catch((err) =>
              console.error('[GuideStore] 同步行程评价到服务端失败:', err)
            );
          }
        }
      },
      saveCurrentGuide: () => {
        const state = get();
        if (!state.generatedGuide) return;
        const existingSaved = state.savedGuides.find(
          (item) => item.guide.id === state.generatedGuide!.id
        );
        const now = new Date().toISOString();
        const saved: SavedGuide = {
          ...existingSaved,
          guide: state.generatedGuide,
          poiStatuses: state.poiStatuses,
          poiReviews: state.poiReviews,
          tripReview: state.tripReview,
          savedAt: existingSaved?.savedAt || now,
          updatedAt: now,
        };
        // Upsert: replace if same id exists, otherwise prepend
        const existing = state.savedGuides.findIndex(
          (s) => s.guide.id === saved.guide.id
        );
        const newSaved = [...state.savedGuides];
        if (existing >= 0) {
          newSaved[existing] = saved;
        } else {
          newSaved.unshift(saved);
        }
        set({ savedGuides: newSaved });

        // 异步同步到服务端：使用 upsert 避免本地有但服务端没有时 PATCH 404
        const userId = useAuthStore.getState().userId;
        if (userId) {
          upsertUserGuide(userId, saved).catch((err) =>
            console.error('[GuideStore] 同步攻略到服务端失败:', err)
          );
        }
      },
      loadSavedGuide: (savedGuide) =>
        set({
          generatedGuide: savedGuide.guide,
          poiStatuses: savedGuide.poiStatuses,
          poiReviews: savedGuide.poiReviews,
          tripReview: savedGuide.tripReview,
        }),
      updateCurrentGuide: (guide) => {
        const state = get();
        const updatedGuide = {
          ...guide,
          version: (guide.version || 0) + 1,
          updatedAt: new Date().toISOString(),
        };
        const updatedSavedGuides = state.savedGuides.map((saved) =>
          saved.guide.id === updatedGuide.id
            ? { ...saved, guide: updatedGuide, updatedAt: updatedGuide.updatedAt }
            : saved
        );
        set({ generatedGuide: updatedGuide, savedGuides: updatedSavedGuides });
        const userId = useAuthStore.getState().userId;
        const saved = updatedSavedGuides.find((item) => item.guide.id === updatedGuide.id);
        if (userId && saved) {
          upsertUserGuide(userId, saved).catch((err) =>
            console.error('[GuideStore] 同步行程修改失败:', err)
          );
        }
      },
      duplicateGuide: (guideId) => {
        const state = get();
        const source = state.savedGuides.find((item) => item.guide.id === guideId);
        if (!source) return null;
        const now = new Date().toISOString();
        const newId = `guide-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const duplicate: SavedGuide = {
          ...source,
          guide: {
            ...source.guide,
            id: newId,
            title: `${source.guide.title || `${source.guide.cityName}${source.guide.days}天行程`}（副本）`,
            createdAt: now,
            updatedAt: now,
            version: 1,
          },
          poiStatuses: {},
          poiReviews: {},
          tripReview: null,
          pinned: false,
          savedAt: now,
          updatedAt: now,
        };
        set({ savedGuides: [duplicate, ...state.savedGuides] });
        const userId = useAuthStore.getState().userId;
        if (userId) upsertUserGuide(userId, duplicate).catch(console.error);
        return newId;
      },
      togglePinnedGuide: (guideId) => {
        const state = get();
        const updated = state.savedGuides.map((item) =>
          item.guide.id === guideId ? { ...item, pinned: !item.pinned } : item
        );
        set({ savedGuides: updated });
        const userId = useAuthStore.getState().userId;
        const saved = updated.find((item) => item.guide.id === guideId);
        if (userId && saved) upsertUserGuide(userId, saved).catch(console.error);
      },
      deleteSavedGuide: (guideId) => {
        set((state) => ({
          savedGuides: state.savedGuides.filter((s) => s.guide.id !== guideId),
        }));
        // 仅删除当前用户的数据，服务端会实时通知其他设备。
        const userId = useAuthStore.getState().userId;
        if (userId) {
          apiDeleteUserGuide(userId, guideId).catch((err) =>
            console.error('[GuideStore] 删除服务端攻略失败:', err)
          );
        }
      },
      resetGuide: () =>
        set({
          preferences: {},
          selectedPoiIds: [],
          generatedGuide: null,
          isGenerating: false,
          poiStatuses: {},
          poiReviews: {},
          tripReview: null,
        }),
      // ============= 服务端同步 =============
      loadGuidesFromServer: async (userId, force, signal) => {
        // 防止并发加载（轮询和 visibilitychange 可能同时触发），但手动同步强制执行
        if (get().isLoadingFromServer && !force) return;

        // 如果已取消则跳过
        if (signal?.aborted) return;

        set({ isLoadingFromServer: true });
        try {
          // 服务端是唯一权威来源。写操作已在用户操作发生时单独上传，
          // 轮询或实时事件只负责拉取，避免旧设备把删除的数据重新创建。
          const serverGuides = await fetchUserGuides(userId, signal);
          if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

          set({
            savedGuides: serverGuides,
            syncedUserId: userId,
            isLoadingFromServer: false,
          });
        } catch (err) {
          // AbortError 是主动取消，静默处理
          if (err instanceof DOMException && err.name === 'AbortError') {
            set({ isLoadingFromServer: false });
            return;
          }
          console.error('[GuideStore] 从服务端加载攻略失败:', err);
          set({ isLoadingFromServer: false });
          throw err;
        }
      },
      clearUserData: () => {
        if (guideSyncTimer) {
          clearTimeout(guideSyncTimer);
          guideSyncTimer = null;
        }
        set({
          preferences: {},
          selectedPoiIds: [],
          generatedGuide: null,
          isGenerating: false,
          poiStatuses: {},
          poiReviews: {},
          tripReview: null,
          savedGuides: [],
          syncedUserId: null,
          isLoadingFromServer: false,
        });
      },
    }),
    {
      name: 'travel-guide-data',
      partialize: (state) => ({
        preferences: state.preferences,
        selectedPoiIds: state.selectedPoiIds,
        generatedGuide: state.generatedGuide,
        poiStatuses: state.poiStatuses,
        poiReviews: state.poiReviews,
        tripReview: state.tripReview,
        savedGuides: state.savedGuides,
        syncedUserId: state.syncedUserId,
      }),
    }
  )
);
