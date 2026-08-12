import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { apiUrl } from '../api/config';

export interface UserAccount {
  id?: number;
  username: string;
  email: string;
  avatar?: string;
  role?: 'admin' | 'user';
  status?: 'active' | 'restricted' | 'banned';
}

interface SessionResponse {
  user: UserAccount;
}

export const AVATAR_PRESETS = ['🐼', '🦊', '🐯', '🦁', '🐸', '🐙', '🦋', '🌸', '🌲', '⛰️', '🏔️', '🌊', '☀️', '🌙', '⭐', '🔥'];

interface AuthState {
  isLoggedIn: boolean;
  currentUser: string;
  email: string;
  avatar: string;
  userId: number | null;
  role: 'admin' | 'user';
  status: 'active' | 'restricted' | 'banned';
  login: (usernameOrEmail: string, password: string) => Promise<string | null>;
  adminLogin: (usernameOrEmail: string, password: string) => Promise<string | null>;
  register: (username: string, email: string, password: string) => Promise<string | null>;
  updateProfile: (data: { username?: string; avatar?: string }) => Promise<string | null>;
  /** 从服务端重新拉取用户信息（头像、用户名等），用于跨设备同步 */
  syncUserFromServer: (signal?: AbortSignal) => Promise<void>;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      isLoggedIn: false,
      currentUser: '',
      email: '',
      avatar: '🐼',
      userId: null,
      role: 'user',
      status: 'active',

      login: async (usernameOrEmail, password) => {
        try {
          const resp = await fetch(apiUrl('/auth/login'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identity: usernameOrEmail, password }),
          });
          const payload = await resp.json().catch(() => ({}));
          if (!resp.ok) return payload.error || '登录失败，请稍后重试';
          const user = (payload as SessionResponse).user;

          set({
            isLoggedIn: true,
            currentUser: user.username,
            email: user.email,
            avatar: user.avatar || '🐼',
            userId: user.id ?? null,
            role: user.role || 'user',
            status: user.status || 'active',
          });
          return null;
        } catch {
          return '网络错误，请稍后重试';
        }
      },

      adminLogin: async (usernameOrEmail, password) => {
        try {
          const resp = await fetch(apiUrl('/auth/admin-login'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identity: usernameOrEmail, password }),
          });
          const payload = await resp.json().catch(() => ({}));
          if (!resp.ok) return payload.error || '管理员登录失败';
          const user = (payload as SessionResponse).user;
          set({ isLoggedIn: true, currentUser: user.username, email: user.email, avatar: user.avatar || '🐼', userId: user.id ?? null, role: user.role || 'user', status: user.status || 'active' });
          return user.role === 'admin' ? null : '该账号没有管理员权限';
        } catch {
          return '网络错误，请稍后重试';
        }
      },

      register: async (username, email, password) => {
        try {
          const defaultAvatar = AVATAR_PRESETS[Math.floor(Math.random() * AVATAR_PRESETS.length)];
          const resp = await fetch(apiUrl('/auth/register'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email, password, avatar: defaultAvatar }),
          });
          const payload = await resp.json().catch(() => ({}));
          if (!resp.ok) return payload.error || '注册失败，请稍后重试';
          const newUser = (payload as SessionResponse).user;

          set({
            isLoggedIn: true,
            currentUser: newUser.username,
            email: newUser.email,
            avatar: newUser.avatar || '🐼',
            userId: newUser.id ?? null,
            role: newUser.role || 'user',
            status: newUser.status || 'active',
          });
          return null;
        } catch {
          return '网络错误，请稍后重试';
        }
      },

      updateProfile: async (data) => {
        const userId = get().userId;
        if (!userId) return '未登录';

        try {
          const resp = await fetch(apiUrl('/auth/profile'), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
          });
          if (!resp.ok) {
            return '保存失败';
          }
          const payload: SessionResponse = await resp.json();
          const updated = payload.user;
          set({
            currentUser: updated.username,
            avatar: updated.avatar || get().avatar,
          });
          return null;
        } catch {
          return '网络错误，请稍后重试';
        }
      },

      syncUserFromServer: async (signal?: AbortSignal) => {
        const userId = get().userId;
        if (!userId) return;
        try {
          const resp = await fetch(apiUrl('/auth/me'), { signal });
          if (resp.status === 401) {
            set({ isLoggedIn: false, currentUser: '', email: '', avatar: '🐼', userId: null, role: 'user', status: 'active' });
            return;
          }
          if (!resp.ok || signal?.aborted) return;
          const payload: SessionResponse = await resp.json();
          const user = payload.user;
          // 更新本地状态（头像、用户名、邮箱），保持登录状态不变
          set({
            currentUser: user.username,
            email: user.email,
            avatar: user.avatar || '🐼',
            role: user.role || 'user',
            status: user.status || 'active',
          });
        } catch (err) {
          // AbortError 是主动取消，静默忽略
          if (err instanceof DOMException && err.name === 'AbortError') return;
          // 静默失败，不影响用户使用
        }
      },

      logout: () => {
        void fetch(apiUrl('/auth/logout'), { method: 'POST' }).catch(() => undefined);
        set({ isLoggedIn: false, currentUser: '', email: '', avatar: '🐼', userId: null, role: 'user', status: 'active' });
      },
    }),
    {
      name: 'travel-auth-session',
      partialize: (state) => ({
        isLoggedIn: state.isLoggedIn,
        currentUser: state.currentUser,
        email: state.email,
        avatar: state.avatar,
        userId: state.userId,
        role: state.role,
        status: state.status,
      }),
    }
  )
);
