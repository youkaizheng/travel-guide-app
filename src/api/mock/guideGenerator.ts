import type { Guide, GuidePreferences, DayPlan, TimeSlot, BudgetLevel } from '../../types/guide';
import type { POI } from '../../types/poi';
import type { CityTravelContent } from '../../types/travelContent';
import { fetchCitySpots, fetchCityHotels, fetchCityRestaurants, fetchCities, fetchCityTravelContent } from '../server';
import { calculateTimeSlotsCost } from '../../utils/price';
import { getBudgetConfig } from '../../constants/budget';

type MealKind = 'breakfast' | 'lunch' | 'dinner';

const MEAL_WINDOWS: Record<MealKind, { preferred: number; start: number; end: number }> = {
  breakfast: { preferred: 8 * 60, start: 6 * 60, end: 10 * 60 },
  lunch: { preferred: 12 * 60 + 15, start: 11 * 60, end: 14 * 60 },
  dinner: { preferred: 18 * 60 + 30, start: 17 * 60, end: 21 * 60 },
};

const MEAL_LABELS: Record<MealKind, string> = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
};

const MAX_DAILY_SIGHTSEEING_MINUTES = 360;
const DEFAULT_SPOT_DURATION = 120;

const generateId = (): string =>
  `guide-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const formatMinutes = (minutes: number) => {
  const normalized = clamp(Math.round(minutes / 5) * 5, 0, 23 * 60 + 55);
  const hour = Math.floor(normalized / 60);
  const minute = normalized % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
};

const getDuration = (poi: POI) =>
  clamp(poi.duration || DEFAULT_SPOT_DURATION, 60, 300);

const toRadians = (degree: number) => (degree * Math.PI) / 180;

const distanceKm = (a?: POI, b?: POI) => {
  if (!a || !b) return 0;
  if (![a.latitude, a.longitude, b.latitude, b.longitude].every(Number.isFinite)) return 0;

  const earthRadiusKm = 6371;
  const latitudeDelta = toRadians(b.latitude - a.latitude);
  const longitudeDelta = toRadians(b.longitude - a.longitude);
  const latitudeA = toRadians(a.latitude);
  const latitudeB = toRadians(b.latitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(latitudeA) * Math.cos(latitudeB) * Math.sin(longitudeDelta / 2) ** 2;

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
};

const estimatedTransferMinutes = (a?: POI, b?: POI) => {
  const distance = distanceKm(a, b);
  if (distance <= 1.5) return 15;
  if (distance <= 5) return 25;
  if (distance <= 15) return 45;
  if (distance <= 30) return 70;
  return 100;
};

const platformRecommendationScore = (poi: POI) =>
  (poi.platformTags || []).reduce((score, tag) => {
    if (/小红书|抖音|大众点评|必吃|爆款|热门|推荐/.test(tag)) return score + 1;
    return score;
  }, 0);

const calculateInterestScore = (poi: POI, interests: string[]): number => {
  if (interests.length === 0) return 1;
  return interests.reduce((score, interest) => {
    const tagScore = poi.tags?.some((tag) => tag.includes(interest) || interest.includes(tag)) ? 2 : 0;
    const platformScore = poi.platformTags?.some((tag) => tag.includes(interest)) ? 1 : 0;
    return score + tagScore + platformScore;
  }, 0);
};

const filterByBudget = (
  pois: POI[],
  budgetLevel: BudgetLevel,
  type: 'hotel' | 'restaurant'
): POI[] => {
  if (type === 'hotel') {
    return pois.filter((poi) => {
      if (budgetLevel === 'budget') return poi.price <= 150;
      if (budgetLevel === 'economy') return poi.price >= 150 && poi.price <= 500;
      if (budgetLevel === 'premium') return poi.price >= 400 && poi.price <= 1500;
      return poi.price >= 1000;
    });
  }

  return pois.filter((poi) => {
    // 餐饮预算按整天控制，不要求每一餐都达到同一价格下限。
    // 高预算行程仍可用本地早餐，晚餐再安排高档体验。
    if (budgetLevel === 'budget') return poi.price <= 120;
    if (budgetLevel === 'economy') return poi.price <= 300;
    if (budgetLevel === 'premium') return poi.price <= 1000;
    return true;
  });
};

const uniquePois = (pois: POI[]) =>
  Array.from(new Map(pois.map((poi) => [poi.id, poi])).values());

const parseOpeningIntervals = (hours?: string): Array<[number, number]> => {
  if (hours?.includes('全天')) return [[0, 24 * 60]];
  if (!hours || hours.includes('预约')) return [];
  const matches = hours.match(/\d{1,2}:\d{2}/g) || [];
  const values = matches.map((value) => {
    const [hour, minute] = value.split(':').map(Number);
    return hour * 60 + minute;
  });
  const intervals: Array<[number, number]> = [];
  for (let index = 0; index + 1 < values.length; index += 2) {
    let end = values[index + 1];
    if (end < values[index]) end += 24 * 60;
    intervals.push([values[index], end]);
  }
  return intervals;
};

const overlapsMealWindow = (restaurant: POI, meal: MealKind) => {
  const intervals = parseOpeningIntervals(restaurant.hours);
  if (intervals.length === 0) return meal !== 'breakfast' && restaurant.hours?.includes('预约');
  const window = MEAL_WINDOWS[meal];
  return intervals.some(([start, end]) => start <= window.end && end >= window.start);
};

const getMealStart = (restaurant: POI, meal: MealKind, earliest: number) => {
  const window = MEAL_WINDOWS[meal];
  const desired = clamp(Math.max(earliest, window.preferred), window.start, window.end);
  const intervals = parseOpeningIntervals(restaurant.hours);
  const openAtDesired = intervals.find(([start, end]) => start <= desired && end >= desired + 45);
  if (openAtDesired) return desired;

  const availableStart = intervals
    .map(([start, end]) => Math.max(start, window.start, earliest))
    .find((start) => start <= window.end);
  return availableStart ?? desired;
};

const getSpotStart = (spot: POI, preferred: number) => {
  const intervals = parseOpeningIntervals(spot.hours);
  if (intervals.length === 0) return preferred;
  const [opening, closing] = intervals[0];
  const latestUsefulStart = Math.max(opening, closing - Math.min(getDuration(spot), 120));
  return clamp(Math.max(preferred, opening), opening, latestUsefulStart);
};

const groupSpotsByDay = (orderedSpots: POI[], days: number): POI[][] => {
  const remaining = [...orderedSpots];
  const groups: POI[][] = [];

  for (let day = 0; day < days; day += 1) {
    if (remaining.length === 0) {
      groups.push([]);
      continue;
    }

    const anchor = remaining.shift()!;
    const group = [anchor];
    let sightseeingMinutes = getDuration(anchor);

    const nearestIndex = remaining
      .map((spot, index) => ({ index, distance: distanceKm(anchor, spot) }))
      .filter(({ index, distance }) =>
        distance <= 25 &&
        sightseeingMinutes + getDuration(remaining[index]) <= MAX_DAILY_SIGHTSEEING_MINUTES
      )
      .sort((a, b) => a.distance - b.distance)[0]?.index;

    if (nearestIndex !== undefined) {
      const [nearest] = remaining.splice(nearestIndex, 1);
      group.push(nearest);
      sightseeingMinutes += getDuration(nearest);
    }

    groups.push(group);
  }

  return groups;
};

const knowledgeRank = (id: string, preferredIds: string[]) => {
  const index = preferredIds.indexOf(id);
  return index < 0 ? 0 : Math.max(1, preferredIds.length - index);
};

const selectNearbyHotel = (hotels: POI[], plannedSpots: POI[], knowledgeIds: string[] = []) => {
  if (hotels.length === 0) return undefined;
  if (plannedSpots.length === 0) {
    return [...hotels].sort((a, b) => b.rating - a.rating)[0];
  }

  return [...hotels].sort((a, b) => {
    const averageDistanceA = plannedSpots.reduce((sum, spot) => sum + distanceKm(a, spot), 0) / plannedSpots.length;
    const averageDistanceB = plannedSpots.reduce((sum, spot) => sum + distanceKm(b, spot), 0) / plannedSpots.length;
    const scoreA = averageDistanceA * 2 - knowledgeRank(a.id, knowledgeIds) * 6 - platformRecommendationScore(a) - a.rating;
    const scoreB = averageDistanceB * 2 - knowledgeRank(b.id, knowledgeIds) * 6 - platformRecommendationScore(b) - b.rating;
    return scoreA - scoreB ||
      platformRecommendationScore(b) - platformRecommendationScore(a) ||
      b.rating - a.rating;
  })[0];
};

const selectRestaurant = (
  restaurants: POI[],
  meal: MealKind,
  nearbyPoi: POI | undefined,
  preferredIds: Set<string>,
  knowledgeIds: string[],
  usageCount: Map<string, number>,
  mealUsageCount: Map<string, number>
) => {
  if (restaurants.length === 0) return undefined;
  const breakfastKeywords = ['早餐', '早茶', '小吃', '面', '粉', '包', '粥', '饼', '饺', '馄饨', '豆浆', '油条', '糕'];
  const isBreakfastFriendly = (restaurant: POI) =>
    [...(restaurant.tags || []), restaurant.cuisine || '', ...(restaurant.signatureDishes || [])]
      .some((text) => breakfastKeywords.some((keyword) => text.includes(keyword)));
  const openCandidates = restaurants.filter((restaurant) => overlapsMealWindow(restaurant, meal));
  let candidates = openCandidates.length > 0 ? openCandidates : restaurants;
  if (meal === 'breakfast') {
    const breakfastCandidates = candidates.filter(isBreakfastFriendly);
    if (breakfastCandidates.length > 0) candidates = breakfastCandidates;
  }

  const selected = [...candidates].sort((a, b) => {
    const score = (restaurant: POI) => {
      const openPenalty = overlapsMealWindow(restaurant, meal) ? 0 : 1000;
      const distancePenalty = nearbyPoi ? distanceKm(restaurant, nearbyPoi) * 2 : 0;
      // 先尽量把可用餐厅各使用一次，再在确实不足时重复。
      const reusePenalty = (usageCount.get(restaurant.id) || 0) * 300;
      const sameMealReusePenalty = (mealUsageCount.get(`${meal}:${restaurant.id}`) || 0) * 500;
      const preferredBonus = preferredIds.has(restaurant.id) ? -12 : 0;
      const knowledgeBonus = knowledgeRank(restaurant.id, knowledgeIds) * -18;
      const breakfastBonus = meal === 'breakfast' && isBreakfastFriendly(restaurant)
        ? -80
        : 0;
      const platformBonus = platformRecommendationScore(restaurant) * -3;
      return openPenalty + distancePenalty + reusePenalty + sameMealReusePenalty + preferredBonus + knowledgeBonus + breakfastBonus + platformBonus - restaurant.rating * 2;
    };
    return score(a) - score(b);
  })[0];

  usageCount.set(selected.id, (usageCount.get(selected.id) || 0) + 1);
  const mealUsageKey = `${meal}:${selected.id}`;
  mealUsageCount.set(mealUsageKey, (mealUsageCount.get(mealUsageKey) || 0) + 1);
  return selected;
};

const addSlot = (slots: TimeSlot[], time: number, label: string, poi?: POI) => {
  if (poi) slots.push({ time: formatMinutes(time), label, poi });
};

const knownPrice = (poi: POI) =>
  poi.priceUnknown ? 0 : Math.max(0, Number(poi.price) || 0);

const enforceBudgetLimit = (
  sourcePlans: DayPlan[],
  preferences: GuidePreferences,
  data: GuidePlanningData
): DayPlan[] => {
  const config = getBudgetConfig(preferences.budgetLevel);
  if (config.dailyMax >= 99999) return sourcePlans;

  const limit = config.dailyMax * preferences.days;
  const plans = sourcePlans.map((dayPlan) => ({
    ...dayPlan,
    slots: dayPlan.slots.map((slot) => ({ ...slot })),
  }));
  const total = () => plans.reduce((sum, dayPlan) => sum + calculateTimeSlotsCost(dayPlan.slots), 0);
  const cheapest = (pois: POI[]) => [...pois].sort((a, b) =>
    knownPrice(a) - knownPrice(b) || b.rating - a.rating
  );

  const replaceExpensiveSlots = (
    type: POI['type'],
    candidatesFor: (slot: TimeSlot) => POI[],
    avoidDuplicate: boolean
  ) => {
    const entries = plans.flatMap((dayPlan, dayIndex) => dayPlan.slots
      .map((slot, slotIndex) => ({ slot, dayIndex, slotIndex }))
      .filter(({ slot }) => slot.poi.type === type))
      .sort((a, b) => knownPrice(b.slot.poi) - knownPrice(a.slot.poi));

    for (const entry of entries) {
      if (total() <= limit) break;
      const usedIds = new Set(plans.flatMap((dayPlan) => dayPlan.slots.map((slot) => slot.poi.id)));
      const replacement = cheapest(candidatesFor(entry.slot)).find((poi) =>
        knownPrice(poi) < knownPrice(entry.slot.poi) && (!avoidDuplicate || !usedIds.has(poi.id))
      );
      if (replacement) plans[entry.dayIndex].slots[entry.slotIndex] = { ...entry.slot, poi: replacement };
    }
  };

  const hotelPool = filterByBudget(data.hotels, preferences.budgetLevel, 'hotel');
  replaceExpensiveSlots('hotel', () => hotelPool.length > 0 ? hotelPool : data.hotels, false);
  replaceExpensiveSlots('restaurant', (slot) => {
    const meal = (Object.keys(MEAL_LABELS) as MealKind[]).find((kind) => MEAL_LABELS[kind] === slot.label);
    const budgetPool = filterByBudget(data.restaurants, preferences.budgetLevel, 'restaurant');
    const pool = budgetPool.length > 0 ? budgetPool : data.restaurants;
    const openPool = meal ? pool.filter((restaurant) => overlapsMealWindow(restaurant, meal)) : pool;
    return openPool.length > 0 ? openPool : pool;
  }, false);
  replaceExpensiveSlots('spot', () => data.spots, true);

  while (total() > limit) {
    const removableSpot = plans.flatMap((dayPlan, dayIndex) => dayPlan.slots
      .map((slot, slotIndex) => ({ slot, dayIndex, slotIndex }))
      .filter(({ slot }) => slot.poi.type === 'spot' && knownPrice(slot.poi) > 0))
      .sort((a, b) => knownPrice(b.slot.poi) - knownPrice(a.slot.poi))[0];
    if (!removableSpot) break;
    plans[removableSpot.dayIndex].slots.splice(removableSpot.slotIndex, 1);
  }

  return plans.map((dayPlan) => ({
    ...dayPlan,
    estimatedCost: calculateTimeSlotsCost(dayPlan.slots),
  }));
};

export interface GuidePlanningData {
  spots: POI[];
  hotels: POI[];
  restaurants: POI[];
  knowledge?: CityTravelContent['recommendations'];
}

export const planGuideDays = (
  preferences: GuidePreferences,
  data: GuidePlanningData
): DayPlan[] => {
  const { days, budgetLevel, interests, selectedPoiIds } = preferences;
  const { spots: allSpots, hotels: allHotels, restaurants: allRestaurants } = data;
  const allPOIs = [...allSpots, ...allHotels, ...allRestaurants];
  const poiMap = new Map(allPOIs.map((poi) => [poi.id, poi]));
  const userPois = (selectedPoiIds || [])
    .map((id) => poiMap.get(id))
    .filter((poi): poi is POI => Boolean(poi));
  const userSpots = userPois.filter((poi) => poi.type === 'spot');
  const userHotels = userPois.filter((poi) => poi.type === 'hotel');
  const userRestaurants = userPois.filter((poi) => poi.type === 'restaurant');
  const knowledge = data.knowledge || { highlights: [], restaurants: [], stays: [] };

  const scoredSpots = [...allSpots].sort((a, b) => {
    const knowledgeDifference = knowledgeRank(b.id, knowledge.highlights) - knowledgeRank(a.id, knowledge.highlights);
    const scoreDifference = calculateInterestScore(b, interests) - calculateInterestScore(a, interests);
    return knowledgeDifference || scoreDifference ||
      platformRecommendationScore(b) - platformRecommendationScore(a) ||
      b.rating - a.rating;
  });
  const candidateSpots = userSpots.length > 0
    ? userSpots
    : scoredSpots.slice(0, Math.min(scoredSpots.length, days * 2));
  const spotGroups = groupSpotsByDay(candidateSpots, days);
  const plannedSpots = spotGroups.flat();

  const budgetHotels = filterByBudget(allHotels, budgetLevel, 'hotel');
  const hotelPool = budgetHotels.length > 0 ? budgetHotels : allHotels;
  const selectedHotel = userHotels[0] || selectNearbyHotel(hotelPool, plannedSpots, knowledge.stays);

  const budgetRestaurants = filterByBudget(allRestaurants, budgetLevel, 'restaurant');
  // 用户手动选择了餐厅后，只能从这些餐厅中排三餐，不能在生成阶段
  // 偷偷换成其他候选项，否则地点、单项价格和路线总价都会与确认页不一致。
  const restaurantPool = userRestaurants.length > 0
    ? uniquePois(userRestaurants)
    : uniquePois(budgetRestaurants.length > 0 ? budgetRestaurants : allRestaurants);
  const preferredRestaurantIds = new Set(userRestaurants.map((restaurant) => restaurant.id));
  const restaurantUsage = new Map<string, number>();
  const restaurantMealUsage = new Map<string, number>();
  const dayPlans: DayPlan[] = [];

  for (let day = 1; day <= days; day += 1) {
    const slots: TimeSlot[] = [];
    const daySpots = spotGroups[day - 1] || [];
    const morningSpot = daySpots[0];
    const afternoonSpot = daySpots[1];

    const breakfast = selectRestaurant(
      restaurantPool,
      'breakfast',
      selectedHotel || morningSpot,
      preferredRestaurantIds,
      knowledge.restaurants,
      restaurantUsage,
      restaurantMealUsage
    );
    const breakfastTime = breakfast ? getMealStart(breakfast, 'breakfast', MEAL_WINDOWS.breakfast.start) : 8 * 60;
    addSlot(slots, breakfastTime, MEAL_LABELS.breakfast, breakfast);

    let morningEnd = 10 * 60 + 30;
    if (morningSpot) {
      const morningStart = getSpotStart(
        morningSpot,
        Math.max(9 * 60, breakfastTime + 60 + estimatedTransferMinutes(breakfast, morningSpot))
      );
      addSlot(slots, morningStart, '上午游览', morningSpot);
      morningEnd = morningStart + getDuration(morningSpot);
    }

    const lunchNearby = afternoonSpot || morningSpot || selectedHotel;
    const lunch = selectRestaurant(
      restaurantPool,
      'lunch',
      lunchNearby,
      preferredRestaurantIds,
      knowledge.restaurants,
      restaurantUsage,
      restaurantMealUsage
    );
    const lunchTime = lunch
      ? getMealStart(
          lunch,
          'lunch',
          clamp(morningEnd + estimatedTransferMinutes(morningSpot, lunch), 11 * 60 + 30, 14 * 60)
        )
      : 12 * 60 + 15;
    addSlot(slots, lunchTime, MEAL_LABELS.lunch, lunch);

    let afternoonEnd = lunchTime + 60;
    if (afternoonSpot) {
      const afternoonStart = getSpotStart(
        afternoonSpot,
        lunchTime + 60 + estimatedTransferMinutes(lunch, afternoonSpot)
      );
      addSlot(slots, afternoonStart, '下午游览', afternoonSpot);
      afternoonEnd = afternoonStart + getDuration(afternoonSpot);
    }

    const dinner = selectRestaurant(
      restaurantPool,
      'dinner',
      afternoonSpot || morningSpot || selectedHotel,
      preferredRestaurantIds,
      knowledge.restaurants,
      restaurantUsage,
      restaurantMealUsage
    );
    const dinnerTime = dinner
      ? getMealStart(
          dinner,
          'dinner',
          clamp(afternoonEnd + estimatedTransferMinutes(afternoonSpot || morningSpot, dinner), 17 * 60 + 30, 20 * 60)
        )
      : 18 * 60 + 30;
    addSlot(slots, dinnerTime, MEAL_LABELS.dinner, dinner);

    if (selectedHotel) {
      addSlot(
        slots,
        clamp(dinnerTime + 60 + estimatedTransferMinutes(dinner, selectedHotel), 20 * 60, 22 * 60 + 30),
        '住宿',
        selectedHotel
      );
    }

    dayPlans.push({
      day,
      date: `第${day}天`,
      slots,
      // 费用直接由最终显示出来的日程卡片求和，保证页头总价与逐项价格完全一致。
      // “价格待确认”的开放数据不计入总价，参考价则正常纳入并明确标注。
      estimatedCost: calculateTimeSlotsCost(slots),
    });
  }

  return enforceBudgetLimit(dayPlans, preferences, data);
};

export const generateGuide = async (preferences: GuidePreferences): Promise<Guide> => {
  await new Promise((resolve) => setTimeout(resolve, 800));

  const { cityId, days, budgetLevel, interests } = preferences;
  const [cityList, allSpots, allHotels, allRestaurants, travelContent] = await Promise.all([
    fetchCities(),
    fetchCitySpots(cityId),
    fetchCityHotels(cityId),
    fetchCityRestaurants(cityId),
    fetchCityTravelContent(cityId).catch(() => undefined),
  ]);

  const city = cityList.find((item) => item.id === cityId);
  if (!city) throw new Error('City not found');

  const dayPlans = planGuideDays(preferences, {
    spots: allSpots,
    hotels: allHotels,
    restaurants: allRestaurants,
    knowledge: travelContent?.recommendations,
  });

  const plannedPoiIds = new Set(dayPlans.flatMap((dayPlan) => dayPlan.slots.map((slot) => slot.poi.id)));
  const sourceCitations = [
    ...(travelContent?.guides || []).map((article) => article.source),
    ...(travelContent?.imageSources || [])
      .filter((item) => plannedPoiIds.has(item.poiId))
      .map((item) => item.source),
  ].filter((source, index, sources) => source.url && sources.findIndex((item) => item.url === source.url) === index);

  return {
    id: generateId(),
    cityId,
    cityName: city.name,
    days,
    budgetLevel,
    interests,
    dayPlans,
    totalEstimatedCost: dayPlans.reduce((sum, dayPlan) => sum + dayPlan.estimatedCost, 0),
    createdAt: new Date().toISOString(),
    sourceCitations,
  };
};
