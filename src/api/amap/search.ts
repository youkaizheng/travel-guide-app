import { amapClient } from './client';
import type { AmapSearchResponse } from './types';

export interface SearchPOIParams {
  keywords?: string;
  types?: string;
  city?: string;
  citylimit?: boolean;
  location?: string;
  radius?: number;
  offset?: number;
  page?: number;
}

export const searchPOI = async (params: SearchPOIParams): Promise<AmapSearchResponse> => {
  const response = await amapClient.get('/place/text', { params });
  return response.data;
};

export const searchNearby = async (
  location: string,
  types: string,
  radius: number = 3000,
  offset: number = 20
): Promise<AmapSearchResponse> => {
  return searchPOI({
    location,
    types,
    radius,
    offset,
  });
};

export const searchInCity = async (
  city: string,
  keywords: string,
  offset: number = 20
): Promise<AmapSearchResponse> => {
  return searchPOI({
    city,
    keywords,
    citylimit: true,
    offset,
  });
};
