import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  color?: string;
  bgColor?: string;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  color = '#FF6B35',
  bgColor = 'rgba(255,107,53,0.1)',
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${className}`}
      style={{ color, backgroundColor: bgColor }}
    >
      {children}
    </span>
  );
};
