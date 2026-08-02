import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { apiUrl } from '../api/config';

export interface UserAccount {
  id?: number;
  username: string;
  email: string;
  password: string;
  avatar?: string;
}

export const AVATAR_PRESETS = ['🐼', '🦊', '🐯', '🦁', '🐸', '🐙', '🦋', '🌸', '🌲', '⛰️', '🏔️', '🌊', '☀️', '🌙', '⭐', '🔥'];

interface AuthState {
  isLoggedIn: boolean;
  currentUser: string;
  email: string;
  avatar: string;
  userId: number | null;
  login: (usernameOrEmail: string, password: string) => Promise<string | null>;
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

      login: async (usernameOrEmail, password) => {
        try {
          let resp = await fetch(apiUrl(`/users?username=${encodeURIComponent(usernameOrEmail)}`));
          let users: UserAccount[] = await resp.json();

          if (users.length === 0) {
            resp = await fetch(apiUrl(`/users?email=${encodeURIComponent(usernameOrEmail)}`));
            users = await resp.json();
          }

          if (users.length === 0) {
            return '用户不存在，请先注册';
          }

          const user = users[0];
          if (user.password !== password) {
            return '密码错误';
          }

          set({
            isLoggedIn: true,
            currentUser: user.username,
            email: user.email,
            avatar: user.avatar || '🐼',
            userId: user.id ?? null,
          });
          return null;
        } catch {
          return '网络错误，请稍后重试';
        }
      },

      register: async (username, email, password) => {
        try {
          let resp = await fetch(apiUrl(`/users?username=${encodeURIComponent(username)}`));
          let users: UserAccount[] = await resp.json();
          if (users.length > 0) {
            return '用户名已被注册';
          }

          resp = await fetch(apiUrl(`/users?email=${encodeURIComponent(email)}`));
          users = await resp.json();
          if (users.length > 0) {
            return '该邮箱已被注册';
          }

          const defaultAvatar = AVATAR_PRESETS[Math.floor(Math.random() * AVATAR_PRESETS.length)];
          resp = await fetch(apiUrl('/users'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email, password, avatar: defaultAvatar }),
          });
          const newUser: UserAccount = await resp.json();

          set({
            isLoggedIn: true,
            currentUser: newUser.username,
            email: newUser.email,
            avatar: newUser.avatar || '🐼',
            userId: newUser.id ?? null,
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
          const resp = await fetch(apiUrl(`/users/${userId}`), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
          });
          if (!resp.ok) {
            return '保存失败';
          }
          const updated: UserAccount = await resp.json();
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
          const resp = await fetch(apiUrl(`/users/${userId}`), { signal });
          if (!resp.ok || signal?.aborted) return;
          const user: UserAccount = await resp.json();
          // 更新本地状态（头像、用户名、邮箱），保持登录状态不变
          set({
            currentUser: user.username,
            email: user.email,
            avatar: user.avatar || '🐼',
          });
        } catch (err) {
          // AbortError 是主动取消，静默忽略
          if (err instanceof DOMException && err.name === 'AbortError') return;
          // 静默失败，不影响用户使用
        }
      },

      logout: () => set({ isLoggedIn: false, currentUser: '', email: '', avatar: '🐼', userId: null }),
    }),
    {
      name: 'travel-auth-session',
      partialize: (state) => ({
        isLoggedIn: state.isLoggedIn,
        currentUser: state.currentUser,
        email: state.email,
        avatar: state.avatar,
        userId: state.userId,
      }),
    }
  )
);
