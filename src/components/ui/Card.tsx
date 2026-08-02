import React from 'react';
import { motion } from 'framer-motion';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  hover?: boolean;
}

export const Card: React.FC<CardProps> = ({ children, className = '', onClick, hover = true }) => {
  return (
    <motion.div
      whileTap={onClick ? { scale: 0.97 } : undefined}
      transition={{ duration: 0.2 }}
      onClick={onClick}
      className={`
        bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-glass overflow-hidden
        transition-all duration-300 relative
        ${hover ? 'hover:border-white/40 hover:bg-white/10 hover:shadow-[0_0_40px_rgba(124,58,237,0.2),0_25px_60px_rgba(0,0,0,0.5)]' : ''}
        ${onClick ? 'cursor-pointer' : ''}
        ${className}
      `}
    >
      {children}
    </motion.div>
  );
};
