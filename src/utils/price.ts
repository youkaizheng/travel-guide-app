import type { BudgetLevel, DayPlan, TimeSlot } from '../types/guide';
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

export const getTimeSlotCost = (slot: TimeSlot): number =>
  slot.poi.priceUnknown ? 0 : Math.max(0, Number(slot.poi.price) || 0);

export const calculateTimeSlotsCost = (slots: TimeSlot[]): number =>
  Math.round(slots.reduce((sum, slot) => sum + getTimeSlotCost(slot), 0));

export const calculatePlannedRouteCost = (dayPlans: DayPlan[]) => {
  const slots = dayPlans.flatMap((dayPlan) => dayPlan.slots);
  const sumType = (type: POI['type']) => slots
    .filter((slot) => slot.poi.type === type)
    .reduce((sum, slot) => sum + getTimeSlotCost(slot), 0);

  const spotCost = sumType('spot');
  const mealCost = sumType('restaurant');
  const hotelCost = sumType('hotel');

  return {
    total: Math.round(spotCost + mealCost + hotelCost),
    spotCost: Math.round(spotCost),
    mealCost: Math.round(mealCost),
    hotelCost: Math.round(hotelCost),
    unknownCount: slots.filter((slot) => slot.poi.priceUnknown).length,
  };
};

export const formatPriceRange = (min: number, max: number): string => {
  if (min === 0 && max === 0) return '免费';
  if (max === 99999) return `¥${min}起`;
  return `¥${min}-${max}`;
};
