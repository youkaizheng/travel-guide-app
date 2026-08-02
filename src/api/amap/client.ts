import axios from 'axios';
import { AMAP_CONFIG } from '../../constants/amap';

export const amapClient = axios.create({
  baseURL: 'https://restapi.amap.com/v3',
  timeout: 10000,
});

amapClient.interceptors.request.use((config) => {
  config.params = {
    ...config.params,
    key: AMAP_CONFIG.key,
  };
  return config;
});
