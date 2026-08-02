import { amapClient } from './client';
import type { AmapGeocodeResponse } from './types';

export const geocode = async (address: string): Promise<AmapGeocodeResponse> => {
  const response = await amapClient.get('/geocode/geo', {
    params: { address },
  });
  return response.data;
};

export const regeocode = async (location: string): Promise<unknown> => {
  const response = await amapClient.get('/geocode/regeo', {
    params: { location },
  });
  return response.data;
};
