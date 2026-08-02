import { useQuery } from '@tanstack/react-query';
import { fetchCities, fetchCitySpots, fetchCityHotels, fetchCityRestaurants, fetchPOIById, fetchAllPOIs } from '../server';

export const useCities = () => {
  return useQuery({
    queryKey: ['cities'],
    queryFn: fetchCities,
    staleTime: 1000 * 60 * 10,
  });
};

export const useCitySearch = (query: string) => {
  return useQuery({
    queryKey: ['citySearch', query],
    queryFn: async () => {
      const cities = await fetchCities();
      const q = query.toLowerCase().trim();
      if (!q) return [];
      return cities.filter(city =>
        city.name.includes(q) ||
        city.pinyin.includes(q) ||
        city.province.includes(q)
      );
    },
    enabled: query.length > 0,
    staleTime: 1000 * 60 * 5,
  });
};

export const useCityPOIs = (cityId: string) => {
  return useQuery({
    queryKey: ['cityPOIs', cityId],
    queryFn: async () => {
      const [spots, hotels, restaurants] = await Promise.all([
        fetchCitySpots(cityId),
        fetchCityHotels(cityId),
        fetchCityRestaurants(cityId),
      ]);
      return { spots, hotels, restaurants, all: [...spots, ...hotels, ...restaurants] };
    },
    enabled: !!cityId,
    staleTime: 1000 * 60 * 5,
  });
};

export const usePOIDetail = (poiId: string | undefined) => {
  return useQuery({
    queryKey: ['poi', poiId],
    queryFn: () => fetchPOIById(poiId!),
    enabled: !!poiId,
    staleTime: 1000 * 60 * 10,
  });
};
