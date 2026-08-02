import React from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';

interface TagProps {
  children: React.ReactNode;
  selected?: boolean;
  onClick?: () => void;
  onRemove?: () => void;
  className?: string;
}

export const Tag: React.FC<TagProps> = ({
  children,
  selected = false,
  onClick,
  onRemove,
  className = '',
}) => {
  return (
    <motion.button
      whileTap={{ scale: 0.95 }}
      onClick={onClick}
      className={`
        inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-sm font-medium
        transition-colors duration-200
        ${selected
          ? 'bg-primary text-white'
          : 'bg-surface text-text-secondary hover:bg-primary/10 hover:text-primary'
        }
        ${onClick ? 'cursor-pointer' : ''}
        ${className}
      `}
    >
      {children}
      {onRemove && (
        <span
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="ml-1 p-0.5 rounded-full hover:bg-white/20"
        >
          <X size={12} />
        </span>
      )}
    </motion.button>
  );
};
