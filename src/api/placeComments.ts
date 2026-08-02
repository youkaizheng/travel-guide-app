import { apiUrl } from './config';
import type { PlaceComment } from '../types/placeComment';

const parseResponse = async <T>(response: Response): Promise<T> => {
  if (response.ok) return response.json() as Promise<T>;
  const payload = await response.json().catch(() => ({}));
  throw new Error(payload.error || '操作失败，请稍后重试');
};

export const fetchPlaceComments = async (poiId: string): Promise<PlaceComment[]> => {
  const response = await fetch(apiUrl(`/place-comments?poiId=${encodeURIComponent(poiId)}`));
  return parseResponse<PlaceComment[]>(response);
};

export const createPlaceComment = async (payload: {
  poiId: string;
  userId: number;
  rating: number;
  content: string;
}): Promise<PlaceComment> => {
  const response = await fetch(apiUrl('/place-comments'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<PlaceComment>(response);
};

export const deletePlaceComment = async (commentId: string, userId: number): Promise<void> => {
  const response = await fetch(apiUrl(`/place-comments/${encodeURIComponent(commentId)}?userId=${userId}`), {
    method: 'DELETE',
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || '删除评论失败');
  }
};
