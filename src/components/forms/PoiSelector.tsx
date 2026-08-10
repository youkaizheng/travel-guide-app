import React, { useMemo, useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  DndContext,
  DragOverlay,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import { Star, MapPin, Check, GripVertical, X, Calendar } from 'lucide-react';
import { useCityPOIs } from '../../api/hooks/useCitySearch';
import { planGuideDays } from '../../api/mock/guideGenerator';
import { calculatePlannedRouteCost, formatPoiPrice, formatPoiRating, formatPrice } from '../../utils/price';
import { getBudgetConfig } from '../../constants/budget';
import { SortablePoiChip } from './SortablePoiChip';
import type { POI } from '../../types/poi';
import type { BudgetLevel } from '../../types/guide';

interface PoiSelectorProps {
  cityId: string;
  days: number;
  budgetLevel: BudgetLevel | null;
  interests: string[];
  selectedPoiIds: string[];
  onSelectionChange: (ids: string[]) => void;
  maxSelection?: number;
}

type FilterTab = 'all' | 'spot' | 'hotel' | 'restaurant';

const filterTabs: { id: FilterTab; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'spot', label: '景点' },
  { id: 'hotel', label: '住宿' },
  { id: 'restaurant', label: '餐饮' },
];

const typeLabelMap: Record<string, string> = {
  spot: '景点',
  hotel: '住宿',
  restaurant: '餐饮',
};

const typeBadgeColorMap: Record<string, string> = {
  spot: 'bg-primary/20 text-primary',
  hotel: 'bg-purple-500/20 text-purple-400',
  restaurant: 'bg-secondary/20 text-secondary',
};

const typeBadgeBorderMap: Record<string, string> = {
  spot: 'border-primary/30',
  hotel: 'border-purple-500/30',
  restaurant: 'border-secondary/30',
};

/**
 * 根据兴趣标签与 POI 的 tags/platformTags 匹配度打分
 */
const scorePoiByInterest = (poi: POI, interests: string[]): number => {
  if (interests.length === 0) return poi.rating;
  const allTags = [...poi.tags, ...poi.platformTags];
  let score = 0;
  for (const interest of interests) {
    if (allTags.some((tag) => tag.includes(interest))) {
      score += 2;
    }
  }
  return score + poi.rating;
};

// --- Skeleton Components ---

const SkeletonPoiCard: React.FC = () => (
  <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden shadow-glass">
    <div className="aspect-video w-full shimmer" />
    <div className="p-3 space-y-2">
      <div className="h-4 w-3/4 rounded shimmer" />
      <div className="flex items-center gap-2">
        <div className="h-3 w-12 rounded shimmer" />
        <div className="h-3 w-16 rounded shimmer" />
      </div>
      <div className="h-3 w-1/2 rounded shimmer" />
    </div>
  </div>
);

const SkeletonGrid: React.FC = () => (
  <div className="grid grid-cols-2 gap-3">
    {Array.from({ length: 6 }).map((_, i) => (
      <SkeletonPoiCard key={i} />
    ))}
  </div>
);

// --- Drag Overlay Chip ---

const DragOverlayChip: React.FC<{ poi: POI; index: number }> = ({ poi, index }) => (
  <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl border-2 border-primary bg-surface-dark shadow-glass z-50 scale-105">
    <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center">
      {index + 1}
    </div>
    <img
      src={poi.images[0] || ''}
      alt={poi.name}
      className="w-12 h-12 rounded-lg object-cover"
    />
    <span className="text-sm font-bold text-text-primary truncate">{poi.name}</span>
  </div>
);

// --- POI Card ---

const PoiCard: React.FC<{
  poi: POI;
  isSelected: boolean;
  onTap: () => void;
}> = ({ poi, isSelected, onTap }) => (
  <motion.button
    whileTap={{ scale: 0.97 }}
    onClick={onTap}
    className={`
      bg-white/5 backdrop-blur-xl rounded-2xl overflow-hidden text-left transition-all duration-200 w-full shadow-glass
      ${isSelected 
        ? 'border-2 border-primary ring-2 ring-primary/20' 
        : 'border border-white/10 hover:border-white/20'
      }
    `}
  >
    {/* Image */}
    <div className="relative aspect-video w-full overflow-hidden">
      <img
        src={poi.images[0] || ''}
        alt={poi.name}
        className="w-full h-full object-cover"
        loading="lazy"
      />
      {/* Selected Indicator */}
      {isSelected && (
        <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-primary flex items-center justify-center shadow-lg">
          <Check size={14} className="text-white" />
        </div>
      )}
      {/* Type Badge */}
      <span
        className={`absolute bottom-2 left-2 text-[10px] font-medium px-2 py-0.5 rounded-full border ${
          typeBadgeColorMap[poi.type]
        } ${typeBadgeBorderMap[poi.type]}`}
      >
        {typeLabelMap[poi.type]}
      </span>
    </div>

    {/* Info */}
    <div className="p-3 space-y-1.5">
      {/* Name */}
      <h4 className="text-sm font-bold text-text-primary truncate leading-tight">
        {poi.name}
      </h4>

      {/* Rating + Price */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1">
          <Star size={12} className="text-yellow-400 fill-yellow-400" />
          <span className="text-xs font-medium text-text-secondary">
            {formatPoiRating(poi)}
          </span>
        </div>
        <span className="text-xs font-bold text-primary">
          {formatPoiPrice(poi)}
        </span>
      </div>

      {/* Address */}
      <div className="flex items-center gap-1 min-w-0">
        <MapPin size={10} className="text-text-muted flex-shrink-0" />
        <span className="text-[11px] text-text-muted truncate">{poi.address}</span>
      </div>
    </div>
  </motion.button>
);

// --- Empty Selected State ---

const EmptySelectedState: React.FC = () => (
  <div className="flex flex-col items-center justify-center py-6 gap-2">
    <div className="w-12 h-12 rounded-full bg-surface flex items-center justify-center">
      <Calendar size={24} className="text-text-muted" />
    </div>
    <p className="text-sm text-text-muted text-center">
      还没有选择景点
    </p>
    <p className="text-xs text-text-muted/70 text-center">
      点击下方景点卡片添加到行程中
    </p>
  </div>
);

// --- Main PoiSelector Component ---

export const PoiSelector: React.FC<PoiSelectorProps> = ({
  cityId,
  days,
  budgetLevel,
  interests,
  selectedPoiIds,
  onSelectionChange,
  maxSelection,
}) => {
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [activeId, setActiveId] = useState<string | null>(null);

  const { data: cityPois, isLoading } = useCityPOIs(cityId);

  const spotLimit = maxSelection ?? days * 2;
  const restaurantLimit = Math.min(days * 3, cityPois?.restaurants.length || days * 3);
  const hotelLimit = 1;

  useEffect(() => {
    if (!cityPois) return;
    const validIds = new Set(cityPois.all.map((poi) => poi.id));
    const validSelection = selectedPoiIds.filter((id) => validIds.has(id));
    if (validSelection.length !== selectedPoiIds.length) onSelectionChange(validSelection);
  }, [cityPois, selectedPoiIds, onSelectionChange]);

  // Sensors - use pointer sensor for mobile friendliness
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  // Selected POIs mapped to objects, maintaining order
  const selectedPois: POI[] = useMemo(() => {
    if (!cityPois) return [];
    const all = cityPois.all;
    return selectedPoiIds
      .map((id) => all.find((p) => p.id === id))
      .filter((p): p is POI => !!p);
  }, [selectedPoiIds, cityPois]);

  const selectedCounts = useMemo(() => ({
    spot: selectedPois.filter((poi) => poi.type === 'spot').length,
    restaurant: selectedPois.filter((poi) => poi.type === 'restaurant').length,
    hotel: selectedPois.filter((poi) => poi.type === 'hotel').length,
  }), [selectedPois]);

  const routeCost = useMemo(() => {
    if (!cityPois || !budgetLevel) {
      return { total: 0, spotCost: 0, mealCost: 0, hotelCost: 0, unknownCount: 0 };
    }
    const dayPlans = planGuideDays(
      { cityId, days, budgetLevel, interests, selectedPoiIds },
      { spots: cityPois.spots, hotels: cityPois.hotels, restaurants: cityPois.restaurants }
    );
    return calculatePlannedRouteCost(dayPlans);
  }, [cityPois, cityId, days, budgetLevel, interests, selectedPoiIds]);
  const budgetMaximum = budgetLevel ? getBudgetConfig(budgetLevel).dailyMax * days : 0;
  const hasBudgetMaximum = budgetMaximum > 0 && budgetMaximum < 99999 * days;

  // Filtered + scored POIs
  const filteredPois: POI[] = useMemo(() => {
    if (!cityPois) return [];
    let list: POI[];
    if (activeTab === 'spot') list = cityPois.spots;
    else if (activeTab === 'hotel') list = cityPois.hotels;
    else if (activeTab === 'restaurant') list = cityPois.restaurants;
    else list = cityPois.all;

    // Score and sort by interest match
    const scored = list.map((poi) => ({
      poi,
      score: scorePoiByInterest(poi, interests),
    }));
    scored.sort((a, b) => b.score - a.score);
    return scored.map((s) => s.poi);
  }, [cityPois, activeTab, interests]);

  const activeIndex = activeId
    ? selectedPoiIds.indexOf(activeId)
    : -1;
  const activePoi = activeId
    ? cityPois?.all.find((p) => p.id === activeId) ?? null
    : null;

  const handleToggle = useCallback(
    (poiId: string) => {
      if (selectedPoiIds.includes(poiId)) {
        onSelectionChange(selectedPoiIds.filter((id) => id !== poiId));
      } else {
        const poi = cityPois?.all.find((item) => item.id === poiId);
        if (!poi || !cityPois) return;
        if (poi.type === 'spot' && selectedCounts.spot < spotLimit) {
          onSelectionChange([...selectedPoiIds, poiId]);
        } else if (poi.type === 'restaurant' && selectedCounts.restaurant < restaurantLimit) {
          onSelectionChange([...selectedPoiIds, poiId]);
        } else if (poi.type === 'hotel') {
          const withoutPreviousHotel = selectedPoiIds.filter(
            (id) => cityPois.all.find((item) => item.id === id)?.type !== 'hotel'
          );
          onSelectionChange([...withoutPreviousHotel, poiId]);
        }
      }
    },
    [selectedPoiIds, onSelectionChange, cityPois, selectedCounts, spotLimit, restaurantLimit]
  );

  const handleRemove = useCallback(
    (poiId: string) => {
      onSelectionChange(selectedPoiIds.filter((id) => id !== poiId));
    },
    [selectedPoiIds, onSelectionChange]
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  }, []);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveId(null);

      if (over && active.id !== over.id) {
        const oldIndex = selectedPoiIds.indexOf(String(active.id));
        const newIndex = selectedPoiIds.indexOf(String(over.id));
        if (oldIndex !== -1 && newIndex !== -1) {
          onSelectionChange(arrayMove(selectedPoiIds, oldIndex, newIndex));
        }
      }
    },
    [selectedPoiIds, onSelectionChange]
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-bold text-text-primary">选择行程地点</h3>
          <p className="text-sm text-text-muted">
            景点、餐饮和住宿分别计算名额
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 text-xs">
          <span className="font-bold text-primary">景点 {selectedCounts.spot}/{spotLimit}</span>
          <span className="text-secondary">餐饮 {selectedCounts.restaurant}/{restaurantLimit}</span>
          <span className="text-purple-300">住宿 {selectedCounts.hotel}/{hotelLimit}</span>
        </div>
      </div>

      {/* Recommended hint */}
      <div className="text-xs text-text-muted bg-surface rounded-xl px-3 py-2">
        每天安排早、中、晚三餐和一处住宿；系统会优先使用不同餐厅，并按营业时间、预算和距离排序。
      </div>

      {/* Selected Zone - Always visible, prominent design */}
      <div className="rounded-2xl border-2 border-primary/20 bg-gradient-to-br from-primary/5 via-primary/3 to-transparent p-3 shadow-card">
        {/* Selected Header */}
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-full bg-primary flex items-center justify-center">
              <Check size={12} className="text-white" />
            </div>
            <span className="text-sm font-bold text-text-primary">
              已选行程地点
            </span>
            {selectedPois.length > 0 && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-primary text-white font-medium">
                {selectedPois.length} 个
              </span>
            )}
          </div>
          {selectedPois.length > 1 && (
            <div className="flex items-center gap-1 text-xs text-text-muted">
              <GripVertical size={12} />
              <span>拖拽调整顺序</span>
            </div>
          )}
        </div>

        {/* Selected Items or Empty State */}
        {selectedPois.length === 0 ? (
          <EmptySelectedState />
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={selectedPoiIds}
              strategy={verticalListSortingStrategy}
            >
              <div className="flex flex-col gap-2 max-h-80 overflow-y-auto pr-1 -mr-1">
                <AnimatePresence>
                  {selectedPois.map((poi, index) => (
                    <motion.div
                      key={poi.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 20 }}
                      transition={{ duration: 0.2 }}
                    >
                      <SortablePoiChip
                        poi={poi}
                        index={index}
                        onRemove={handleRemove}
                      />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </SortableContext>
            <DragOverlay>
              {activePoi && activeIndex >= 0 ? (
                <DragOverlayChip poi={activePoi} index={activeIndex} />
              ) : null}
            </DragOverlay>
          </DndContext>
        )}

        {selectedPois.length > 0 && (
          <div className="mt-3 rounded-xl border border-white/10 bg-black/15 px-3 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-text-muted">按最终安排计算的预计总价</span>
              <span className="font-bold text-primary">{formatPrice(routeCost.total)}</span>
            </div>
            <div className="mt-1 text-[11px] text-text-muted/80">
              景点 {formatPrice(routeCost.spotCost)} · 三餐 {formatPrice(routeCost.mealCost)} · 住宿 {formatPrice(routeCost.hotelCost)}
              {routeCost.unknownCount > 0 ? ` · ${routeCost.unknownCount} 项价格待确认未计入` : ''}
            </div>
            <div className="mt-1 text-[10px] text-cyan-300/70">
              已按实际营业时间、地点顺序及每天三餐和住宿排程计算，生成后金额保持一致。
            </div>
            {hasBudgetMaximum && (
              <div className={`mt-1 text-[10px] ${routeCost.total <= budgetMaximum ? 'text-emerald-300/80' : 'text-red-300'}`}>
                预算上限 {formatPrice(budgetMaximum)} · {routeCost.total <= budgetMaximum
                  ? `剩余 ${formatPrice(budgetMaximum - routeCost.total)}`
                  : `仍超出 ${formatPrice(routeCost.total - budgetMaximum)}，请减少地点或提高预算`}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 bg-surface rounded-xl p-1">
        {filterTabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
              activeTab === tab.id
                ? 'bg-white/10 text-white shadow-glass'
                : 'text-white/40 hover:text-white/70'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* POI Grid */}
      {isLoading ? (
        <SkeletonGrid />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {filteredPois.map((poi, index) => {
            const isSelected = selectedPoiIds.includes(poi.id);
            // Show order number if selected
            const selectedIndex = selectedPoiIds.indexOf(poi.id);

            return (
              <motion.div
                key={poi.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.3,
                  delay: index * 0.05,
                  ease: [0.4, 0, 0.2, 1],
                }}
                className="relative"
              >
                {/* Selected order badge on grid card */}
                {isSelected && (
                  <div className="absolute -top-2 -left-2 z-10 w-7 h-7 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center shadow-lg">
                    {selectedIndex + 1}
                  </div>
                )}
                <PoiCard
                  poi={poi}
                  isSelected={isSelected}
                  onTap={() => handleToggle(poi.id)}
                />
              </motion.div>
            );
          })}

          {/* Empty State */}
          {filteredPois.length === 0 && (
            <div className="col-span-2 py-12 text-center">
              <MapPin size={40} className="text-text-muted/30 mx-auto mb-3" />
              <p className="text-sm text-text-muted">暂无该类型的景点</p>
            </div>
          )}
        </div>
      )}

      {/* Selection Full Warning */}
      {selectedCounts.spot >= spotLimit && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-xs text-center text-text-muted bg-surface rounded-xl px-3 py-2"
        >
          景点已达上限（{spotLimit} 个）；餐饮和住宿仍可在对应分类中调整
        </motion.div>
      )}
    </div>
  );
};
