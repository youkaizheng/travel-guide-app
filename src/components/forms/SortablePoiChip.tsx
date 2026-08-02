import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, X, Star } from 'lucide-react';
import type { POI } from '../../types/poi';
import { formatPoiPrice, formatPoiRating } from '../../utils/price';

interface SortablePoiChipProps {
  poi: POI;
  index: number;
  onRemove: (id: string) => void;
}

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

export const SortablePoiChip: React.FC<SortablePoiChipProps> = ({
  poi,
  index,
  onRemove,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: poi.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`
        flex items-center gap-2.5 px-2.5 py-2 rounded-xl border-2
        transition-shadow duration-200 min-w-0 shrink-0
        ${isDragging
          ? 'border-primary shadow-glass z-50 scale-105 opacity-90 bg-surface-dark'
          : 'border-primary/15 bg-primary/5'
        }
      `}
    >
      {/* Visit Order Badge */}
      <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center">
        {index + 1}
      </div>

      {/* Drag Handle */}
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        className="flex-shrink-0 flex items-center justify-center w-7 h-7 rounded-full
                   text-white/40 hover:text-white/70 active:bg-white/10 cursor-grab active:cursor-grabbing
                   touch-none"
        aria-label="拖拽排序"
      >
        <GripVertical size={14} />
      </button>

      {/* Thumbnail */}
      <img
        src={poi.images[0] || ''}
        alt={poi.name}
        className="w-12 h-12 rounded-lg object-cover flex-shrink-0"
        loading="lazy"
      />

      {/* Info */}
      <div className="flex flex-col min-w-0 flex-1 gap-0.5">
        <span className="text-sm font-bold text-text-primary truncate leading-tight">
          {poi.name}
        </span>
        <div className="flex items-center gap-1.5">
          <span
            className={`text-[10px] px-1.5 py-0.5 rounded-full leading-tight ${
              typeBadgeColorMap[poi.type] || 'bg-white/10 text-white/40'
            }`}
          >
            {typeLabelMap[poi.type] || poi.type}
          </span>
          <div className="flex items-center gap-0.5">
            <Star size={10} className="text-yellow-400 fill-yellow-400" />
            <span className="text-[10px] text-text-muted">{formatPoiRating(poi)}</span>
          </div>
          <span className="text-[10px] text-text-muted">
            {formatPoiPrice(poi)}
          </span>
        </div>
      </div>

      {/* Remove Button */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onRemove(poi.id);
        }}
        className="flex-shrink-0 flex items-center justify-center w-7 h-7 rounded-full
                   text-white/40 hover:text-red-400 hover:bg-red-500/10
                   active:bg-red-500/20 transition-colors"
        aria-label="移除"
      >
        <X size={16} />
      </button>
    </div>
  );
};
