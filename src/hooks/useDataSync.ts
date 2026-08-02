import { useEffect, useRef } from 'react';
import { useAuthStore } from '../stores/useAuthStore';
import { useGuideStore } from '../stores/useGuideStore';
import { useFavoriteStore } from '../stores/useFavoriteStore';
import { eventStreamUrl } from '../api/config';

/** 同步间隔（毫秒）— 15 秒轮询 */
const SYNC_INTERVAL = 15_000;

/** 同步节流间隔（毫秒）— 两次同步之间至少间隔 5 秒 */
const SYNC_THROTTLE = 5_000;

/** 上次同步时间戳 */
let lastSyncTime = 0;

/** 当前进行中的同步 AbortController */
let syncAbortController: AbortController | null = null;

/**
 * 取消当前正在进行的同步请求（切换页面/导航时调用，避免 ERR_ABORTED）
 */
const cancelSync = () => {
  if (syncAbortController) {
    syncAbortController.abort();
    syncAbortController = null;
  }
};

/**
 * 执行一次完整的同步：从中央服务拉取当前用户的权威数据。
 * 带节流保护和主动取消能力。
 *
 * @param force 是否强制同步（绕过 isLoadingFromServer 和节流保护）
 */
export interface SyncResult {
  success: boolean;
  error?: string;
}

const doSync = async (force: boolean): Promise<SyncResult> => {
  const currentUserId = useAuthStore.getState().userId;
  const currentLoggedIn = useAuthStore.getState().isLoggedIn;
  if (!currentLoggedIn || currentUserId == null) {
    return { success: false, error: '请先登录后再同步' };
  }

  // 节流保护：非 force 模式下，两次同步间隔至少 5 秒
  const now = Date.now();
  if (!force && now - lastSyncTime < SYNC_THROTTLE) {
    return { success: true };
  }

  // 取消前一次未完成的同步（避免并发请求导致 ERR_ABORTED）
  cancelSync();

  const controller = new AbortController();
  syncAbortController = controller;
  lastSyncTime = now;

  try {
    const authStore = useAuthStore.getState();
    const guideStore = useGuideStore.getState();
    const favoriteStore = useFavoriteStore.getState();

    // 同步用户信息（头像、用户名等）
    await authStore.syncUserFromServer(controller.signal);

    // 同步攻略和收藏数据（并行执行）
    await Promise.all([
      guideStore.loadGuidesFromServer(currentUserId, force, controller.signal),
      favoriteStore.loadFavoritesFromServer(currentUserId, force, controller.signal),
    ]);
    return { success: true };
  } catch (err) {
    // AbortError 是主动取消，静默忽略
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: '同步已取消' };
    }
    console.error('[DataSync] 同步失败:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : '无法连接同步服务器',
    };
  } finally {
    // 仅在当前 controller 仍是活跃的才清理（防止覆盖新创建的 controller）
    if (syncAbortController === controller) {
      syncAbortController = null;
    }
  }
};

/**
 * 手动触发一次完整的数据同步。
 * 可在任意组件中调用，无需通过 Hook。
 * 使用 force 模式，绕过节流保护。
 */
export const manualSync = () => {
  const currentUserId = useAuthStore.getState().userId;
  const currentLoggedIn = useAuthStore.getState().isLoggedIn;
  if (!currentLoggedIn || currentUserId == null) {
    return Promise.resolve<SyncResult>({ success: false, error: '请先登录后再同步' });
  }
  return doSync(true);
};

/**
 * 全局数据同步 Hook
 *
 * 自动在以下时机触发数据同步：
 * - 页面加载/刷新（已登录）：强制从服务端同步
 * - 登录成功：从服务端拉取该用户的数据
 * - 退出登录：清空本地的攻略和收藏数据
 * - 切换用户：从服务端加载新用户的数据
 * - 页面重新可见（切回标签页）：从服务端拉取最新数据
 * - 窗口获得焦点：从服务端拉取最新数据
 * - 定时轮询（每 15 秒）：自动同步最新数据
 * - 同浏览器其他标签页数据变更（storage 事件）：自动同步
 *
 * 在 App 顶层挂载一次即可。
 */
export const useDataSync = () => {
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const userId = useAuthStore((s) => s.userId);

  const prevLoggedIn = useRef(isLoggedIn);
  const prevUserId = useRef(userId);
  const isMounted = useRef(false);

  // ====== 主 effect：登录状态变化 + 首次挂载 ======
  useEffect(() => {
    const guideStore = useGuideStore.getState();
    const favoriteStore = useFavoriteStore.getState();

    // 场景 1：从已登录变为未登录 → 清空用户数据
    if (prevLoggedIn.current && !isLoggedIn) {
      guideStore.clearUserData();
      favoriteStore.clearFavorites();
      cancelSync();
      lastSyncTime = 0;
      prevLoggedIn.current = isLoggedIn;
      prevUserId.current = userId;
      return;
    }

    // 判断是否是组件首次 mount（页面加载/刷新）
    const isFirstMount = !isMounted.current;
    isMounted.current = true;

    // 场景 2：从未登录变为已登录，或切换了用户
    const justLoggedIn = !prevLoggedIn.current && isLoggedIn;
    const userChanged = isLoggedIn && prevUserId.current !== userId;
    // 场景 3：store 中的 syncedUserId 与当前用户不一致
    const needsResync =
      isLoggedIn &&
      userId != null &&
      guideStore.syncedUserId !== userId;
    const favoritesNeedResync =
      isLoggedIn &&
      userId != null &&
      favoriteStore.syncedUserId !== userId;
    // 场景 4：页面刷新后已登录 → 强制从服务端同步
    const refreshSync = isFirstMount && isLoggedIn && userId != null;

    if (justLoggedIn || userChanged || needsResync || favoritesNeedResync || refreshSync) {
      if (userId != null) {
        doSync(true);
      }
    }

    prevLoggedIn.current = isLoggedIn;
    prevUserId.current = userId;
  }, [isLoggedIn, userId]);

  // ====== 服务端实时事件：其他设备写入后立即拉取 ======
  useEffect(() => {
    if (!isLoggedIn || userId == null) return;

    const events = new EventSource(eventStreamUrl(userId));
    events.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as { type?: string };
        if (payload.type && payload.type !== 'connected') void doSync(true);
      } catch {
        // 忽略无法识别的心跳或事件，轮询仍会作为兜底。
      }
    };
    events.onerror = () => {
      // EventSource 会自动重连，轮询机制同时保留。
    };

    return () => events.close();
  }, [isLoggedIn, userId]);

  // ====== visibilitychange 监听：切回标签页时自动同步 ======
  useEffect(() => {
    if (!isLoggedIn || userId == null) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        doSync(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isLoggedIn, userId]);

  // ====== window focus 监听：窗口获得焦点时自动同步 ======
  useEffect(() => {
    if (!isLoggedIn || userId == null) return;

    const handleFocus = () => {
      doSync(false);
    };

    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
    };
  }, [isLoggedIn, userId]);

  // ====== storage 事件监听：同浏览器其他标签页数据变更时同步 ======
  useEffect(() => {
    if (!isLoggedIn || userId == null) return;

    const handleStorageChange = (e: StorageEvent) => {
      if (
        e.key === 'travel-auth-session' ||
        e.key === 'travel-guide-data' ||
        e.key === 'favorite-storage'
      ) {
        doSync(false);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [isLoggedIn, userId]);

  // ====== 定时轮询：每 15 秒自动同步 ======
  useEffect(() => {
    if (!isLoggedIn || userId == null) return;

    const timer = setInterval(() => {
      doSync(false);
    }, SYNC_INTERVAL);

    return () => clearInterval(timer);
  }, [isLoggedIn, userId]);

  // ====== 组件卸载时取消同步请求 ======
  useEffect(() => {
    return () => {
      cancelSync();
    };
  }, []);
};
