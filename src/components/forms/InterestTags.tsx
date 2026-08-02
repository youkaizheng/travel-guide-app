import React from 'react';
import { motion } from 'framer-motion';
import { Mountain, Landmark, Camera, UtensilsCrossed, Baby, ShoppingBag, Palette, Tent } from 'lucide-react';
import { INTEREST_TAGS } from '../../constants/budget';

interface InterestTagsProps {
  value: string[];
  onChange: (tags: string[]) => void;
}

const iconMap = {
  Mountain,
  Landmark,
  Camera,
  UtensilsCrossed,
  Baby,
  ShoppingBag,
  Palette,
  Tent,
};

export const InterestTags: React.FC<InterestTagsProps> = ({ value, onChange }) => {
  const toggleTag = (tagId: string) => {
    if (value.includes(tagId)) {
      onChange(value.filter((t) => t !== tagId));
    } else {
      onChange([...value, tagId]);
    }
  };

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-bold text-text-primary">你对什么感兴趣？</h3>
      <p className="text-sm text-text-muted">多选，我们将为你推荐更精准的景点</p>
      <div className="flex flex-wrap gap-3">
        {INTEREST_TAGS.map((tag) => {
          const Icon = iconMap[tag.icon as keyof typeof iconMap] || Mountain;
          const isSelected = value.includes(tag.id);

          return (
            <motion.button
              key={tag.id}
              whileTap={{ scale: 0.95 }}
              onClick={() => toggleTag(tag.id)}
              className={`
                flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium
                transition-all duration-300 border-2 relative
                ${isSelected
                  ? 'bg-primary text-white border-primary shadow-lg shadow-primary/25'
                  : 'bg-white/5 text-white/70 border-white/10 hover:border-primary/50 hover:bg-white/10 hover:shadow-[0_0_25px_rgba(124,58,237,0.15),0_10px_30px_rgba(0,0,0,0.3)]'
                }
              `}
            >
              <Icon size={16} />
              {tag.name}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};
