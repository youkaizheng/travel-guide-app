import type { BudgetLevel } from '../types/guide';
import type { POI } from '../types/poi';
import { getBudgetConfig } from '../constants/budget';

export const getBudgetLevelByDaily = (dailyCost: number): BudgetLevel => {
  if (dailyCost < 200) return 'budget';
  if (dailyCost < 500) return 'economy';
  if (dailyCost < 1000) return 'premium';
  return 'luxury';
};

export const estimateTotalCost = (
  days: number,
  budgetLevel: BudgetLevel,
  numSpots: number,
  numRestaurants: number
): number => {
  const config = getBudgetConfig(budgetLevel);
  const avgDaily = (config.dailyMin + Math.min(config.dailyMax, 3000)) / 2;
  const baseCost = avgDaily * days;
  const spotCost = numSpots * (budgetLevel === 'budget' ? 30 : budgetLevel === 'luxury' ? 150 : 80);
  const foodCost = numRestaurants * (budgetLevel === 'budget' ? 40 : budgetLevel === 'luxury' ? 300 : 120);
  return Math.round(baseCost + spotCost + foodCost);
};

export const formatPrice = (price: number): string => {
  if (price >= 10000) {
    return `¥${(price / 10000).toFixed(1)}万`;
  }
  return `¥${price}`;
};

export const formatPoiPrice = (poi: {
  price: number;
  type?: 'spot' | 'hotel' | 'restaurant';
  priceUnknown?: boolean;
  priceEstimated?: boolean;
}) => {
  if (poi.priceUnknown) return '价格待确认';
  const formatted = poi.price === 0 ? '免费' : formatPrice(poi.price);
  if (poi.price === 0) return formatted;
  const unit = poi.type === 'hotel' ? '/晚' : poi.type === 'restaurant' ? '/人' : '/人';
  return `${poi.priceEstimated ? '约' : ''}${formatted}${unit}`;
};

export const formatPoiRating = (poi: { rating: number; ratingSource?: string }) =>
  poi.ratingSource === 'unrated' || !(poi.rating > 0) ? '暂无评分' : poi.rating.toFixed(1);

export const calculateSelectedRouteCost = (pois: POI[], days: number) => {
  const knownPrice = (poi: POI) => poi.priceUnknown ? 0 : Math.max(0, Number(poi.price) || 0);
  const spots = pois.filter((poi) => poi.type === 'spot');
  const restaurants = pois.filter((poi) => poi.type === 'restaurant');
  const hotel = pois.find((poi) => poi.type === 'hotel');
  const mealSlots = Math.max(0, days * 3);
  const spotCost = spots.reduce((sum, poi) => sum + knownPrice(poi), 0);
  const mealCost = restaurants.length === 0
    ? 0
    : Array.from({ length: mealSlots }, (_, index) => knownPrice(restaurants[index % restaurants.length]))
      .reduce((sum, price) => sum + price, 0);
  const hotelCost = hotel ? knownPrice(hotel) * Math.max(1, days) : 0;
  const unknownCount = pois.filter((poi) => poi.priceUnknown).length;

  return {
    total: Math.round(spotCost + mealCost + hotelCost),
    spotCost: Math.round(spotCost),
    mealCost: Math.round(mealCost),
    hotelCost: Math.round(hotelCost),
    unknownCount,
  };
};

export const formatPriceRange = (min: number, max: number): string => {
  if (min === 0 && max === 0) return '免费';
  if (max === 99999) return `¥${min}起`;
  return `¥${min}-${max}`;
};
