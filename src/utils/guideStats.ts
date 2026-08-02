import type { SavedGuide } from '../stores/useGuideStore';

type GuideProgress = Pick<SavedGuide, 'guide' | 'poiStatuses'>;

export const hasDisplayableSchedule = (savedGuide: SavedGuide) =>
  Array.isArray(savedGuide.guide?.dayPlans) &&
  savedGuide.guide.dayPlans.some(
    (day) =>
      Array.isArray(day?.slots) &&
      day.slots.some((slot) => Boolean(slot?.poi?.id))
  );

export const getCompletedPlaceIds = (guides: GuideProgress[]) => {
  const completedPlaceIds = new Set<string>();

  guides.forEach((guideProgress) => {
    if (!Array.isArray(guideProgress.guide?.dayPlans)) return;

    guideProgress.guide.dayPlans.forEach((day) => {
      if (!Array.isArray(day?.slots)) return;

      day.slots.forEach((slot) => {
        if (
          slot?.poi?.id &&
          guideProgress.poiStatuses?.[slot.poi.id] === 'completed'
        ) {
          // 景点、酒店、餐厅等所有实际完成的地点都属于足迹；同一地点只计一次。
          completedPlaceIds.add(slot.poi.id);
        }
      });
    });
  });

  return completedPlaceIds;
};
