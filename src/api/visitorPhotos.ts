import { apiUrl } from './config';
import type { VisitorPhoto } from '../types/visitorPhoto';

const parseResponse = async <T>(response: Response): Promise<T> => {
  if (response.ok) return response.json() as Promise<T>;
  const payload = await response.json().catch(() => ({}));
  throw new Error(payload.error || '操作失败，请稍后重试');
};

export const fetchVisitorPhotos = async (poiId: string): Promise<VisitorPhoto[]> => {
  const response = await fetch(apiUrl(`/visitor-photos?poiId=${encodeURIComponent(poiId)}`));
  return parseResponse<VisitorPhoto[]>(response);
};

export const uploadVisitorPhoto = async (payload: {
  poiId: string;
  userId: number;
  username: string;
  userAvatar?: string;
  imageData: string;
}): Promise<VisitorPhoto> => {
  const response = await fetch(apiUrl('/visitor-photos'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<VisitorPhoto>(response);
};

export const deleteVisitorPhoto = async (photoId: string, userId: number): Promise<void> => {
  const response = await fetch(apiUrl(`/visitor-photos/${encodeURIComponent(photoId)}?userId=${userId}`), {
    method: 'DELETE',
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || '删除失败，请稍后重试');
  }
};
