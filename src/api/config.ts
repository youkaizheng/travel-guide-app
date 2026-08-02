const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim();

export const API_BASE = (configuredBase || '/api').replace(/\/$/, '');

export const apiUrl = (path: string) =>
  `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;

export const eventStreamUrl = (userId: number) =>
  apiUrl(`/events?userId=${encodeURIComponent(userId)}`);
