/** 用户数据同步 API。所有写操作都由中央同步服务按用户隔离执行。 */
import type { POI } from '../types/poi';
import type { SavedGuide } from '../stores/useGuideStore';
import { apiUrl } from './config';

const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const response = await fetch(apiUrl(path), init);
  if (!response.ok) {
    const details = await response.text().catch(() => '');
    throw new Error(details || `同步请求失败（HTTP ${response.status}）`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
};

export const fetchUserGuides = (userId: number, signal?: AbortSignal) =>
  request<SavedGuide[]>(`/sync/users/${userId}/guides`, { signal });

export const upsertUserGuide = (
  userId: number,
  savedGuide: SavedGuide,
  signal?: AbortSignal
) =>
  request<SavedGuide>(
    `/sync/users/${userId}/guides/${encodeURIComponent(savedGuide.guide.id)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(savedGuide),
      signal,
    }
  );

export type GuidePatch = Pick<Partial<SavedGuide>, 'poiStatuses' | 'poiReviews' | 'tripReview'>;

export const patchUserGuide = (
  userId: number,
  guideId: string,
  changes: GuidePatch,
  signal?: AbortSignal
) =>
  request<SavedGuide>(`/sync/users/${userId}/guides/${encodeURIComponent(guideId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(changes),
    signal,
  });

export const deleteUserGuide = (
  userId: number,
  guideId: string,
  signal?: AbortSignal
) =>
  request<void>(`/sync/users/${userId}/guides/${encodeURIComponent(guideId)}`, {
    method: 'DELETE',
    signal,
  });

export const fetchUserFavorites = (userId: number, signal?: AbortSignal) =>
  request<POI[]>(`/sync/users/${userId}/favorites`, { signal });

export const addUserFavorite = (
  userId: number,
  poi: POI,
  signal?: AbortSignal
) =>
  request<POI>(`/sync/users/${userId}/favorites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ poi }),
    signal,
  });

export const removeUserFavorite = (
  userId: number,
  poiId: string,
  signal?: AbortSignal
) =>
  request<void>(`/sync/users/${userId}/favorites/${encodeURIComponent(poiId)}`, {
    method: 'DELETE',
    signal,
  });
