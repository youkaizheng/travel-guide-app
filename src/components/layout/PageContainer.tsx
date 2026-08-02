import React from 'react';

interface PageContainerProps {
  children: React.ReactNode;
  className?: string;
  padding?: boolean;
}

export const PageContainer: React.FC<PageContainerProps> = ({
  children,
  className = '',
  padding = true,
}) => {
  return (
    <div
      className={`
        min-h-screen
        ${padding ? 'px-4' : ''}
        pb-24 md:pb-8
        md:pt-16
        ${className}
      `}
    >
      {children}
    </div>
  );
};
