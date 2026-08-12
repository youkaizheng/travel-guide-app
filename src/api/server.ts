import axios from 'axios';
import type { City } from '../types/city';
import type { POI, Review } from '../types/poi';
import type { CityTravelContent } from '../types/travelContent';
import { API_BASE } from './config';

const api = axios.create({ baseURL: API_BASE });

export const fetchCities = async (): Promise<City[]> => {
  const { data } = await api.get('/cities');
  return data;
};

export const fetchSpots = async (): Promise<POI[]> => {
  const { data } = await api.get('/spots');
  return data;
};

export const fetchHotels = async (): Promise<POI[]> => {
  const { data } = await api.get('/hotels');
  return data;
};

export const fetchRestaurants = async (): Promise<POI[]> => {
  const { data } = await api.get('/restaurants');
  return data;
};

export const fetchReviews = async (): Promise<Review[]> => {
  const { data } = await api.get('/reviews');
  return data;
};

export const fetchCitySpots = async (cityId: string): Promise<POI[]> => {
  const { data } = await api.get(`/spots?cityId=${cityId}`);
  return data;
};

export const fetchCityHotels = async (cityId: string): Promise<POI[]> => {
  const { data } = await api.get(`/hotels?cityId=${cityId}`);
  return data;
};

export const fetchCityRestaurants = async (cityId: string): Promise<POI[]> => {
  const { data } = await api.get(`/restaurants?cityId=${cityId}`);
  return data;
};

export const fetchCityTravelContent = async (cityId: string): Promise<CityTravelContent> => {
  const { data } = await api.get(`/travel-content/${encodeURIComponent(cityId)}`);
  return data;
};

export const fetchPOIById = async (id: string): Promise<POI | undefined> => {
  const { data: spot } = await api.get(`/spots/${id}`).catch(() => ({ data: null }));
  if (spot) return spot;
  const { data: hotel } = await api.get(`/hotels/${id}`).catch(() => ({ data: null }));
  if (hotel) return hotel;
  const { data: restaurant } = await api.get(`/restaurants/${id}`).catch(() => ({ data: null }));
  return restaurant || undefined;
};

export const fetchCityReviews = async (cityId: string): Promise<Review[]> => {
  const { data } = await api.get(`/reviews?cityId=${cityId}&_limit=10`);
  return data;
};

export const fetchAllPOIs = async (): Promise<POI[]> => {
  const [spotsRes, hotelsRes, restaurantsRes] = await Promise.all([
    api.get('/spots'),
    api.get('/hotels'),
    api.get('/restaurants'),
  ]);
  return [...spotsRes.data, ...hotelsRes.data, ...restaurantsRes.data];
};
