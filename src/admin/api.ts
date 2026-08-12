import { apiUrl } from '../api/config';
import type {
  AdminCity,
  AdminPlace,
  AdminPlaceType,
  AdminUser,
  AdminUserStatus,
  AdminSettings,
  BulkImportResult,
  ModerationItem,
  OverviewData,
} from './types';

async function adminRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || '后台请求失败');
  return payload as T;
}

export const adminApi = {
  overview: () => adminRequest<OverviewData>('/admin/overview'),

  users: (search = '', status = 'all') => {
    const query = new URLSearchParams({ search, status });
    return adminRequest<{ users: AdminUser[]; total: number }>(`/admin/users?${query}`);
  },

  updateUser: (userId: number, status: AdminUserStatus) =>
    adminRequest<{ user: AdminUser }>(`/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  locations: (cityId = '', type = 'all', search = '') => {
    const query = new URLSearchParams({ cityId, type, search });
    return adminRequest<{ cities: AdminCity[]; places: AdminPlace[]; total: number }>(`/admin/locations?${query}`);
  },

  updatePlace: (type: AdminPlaceType, placeId: string, changes: Partial<AdminPlace>) =>
    adminRequest<{ place: AdminPlace }>(`/admin/locations/${type}/${encodeURIComponent(placeId)}`, {
      method: 'PATCH',
      body: JSON.stringify(changes),
    }),

  createPlace: (place: Partial<AdminPlace> & Pick<AdminPlace, 'cityId' | 'name' | 'type'>) =>
    adminRequest<{ place: AdminPlace }>('/admin/locations', {
      method: 'POST',
      body: JSON.stringify(place),
    }),

  bulkImportPlaces: (items: Array<Record<string, unknown>>, mode: 'skip' | 'update') =>
    adminRequest<BulkImportResult>('/admin/locations/bulk', {
      method: 'POST',
      body: JSON.stringify({ items, mode }),
    }),

  settings: () => adminRequest<{ settings: AdminSettings }>('/admin/settings'),

  updateSettings: (settings: Partial<AdminSettings>) =>
    adminRequest<{ settings: AdminSettings }>('/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    }),

  changePassword: (oldPassword: string, newPassword: string) =>
    adminRequest<Record<string, never>>('/auth/password', {
      method: 'PATCH',
      body: JSON.stringify({ oldPassword, newPassword }),
    }),

  moderation: (status = 'pending') =>
    adminRequest<{ items: ModerationItem[]; total: number }>(`/admin/moderation?status=${encodeURIComponent(status)}`),

  moderate: (item: ModerationItem, action: 'approve' | 'reject' | 'block') =>
    adminRequest<{ item: ModerationItem }>(`/admin/moderation/${item.kind}/${encodeURIComponent(item.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    }),
};
