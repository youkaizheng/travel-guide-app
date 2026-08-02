import React from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, MapPin } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSearchStore } from '../../stores/useSearchStore';

interface HeaderProps {
  title?: string;
  showBack?: boolean;
  transparent?: boolean;
  onBack?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  showBack = false,
  transparent = false,
  onBack,
}) => {
  const navigate = useNavigate();
  const selectedCity = useSearchStore((state) => state.selectedCity);

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      navigate(-1);
    }
  };

  return (
    <motion.header
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className={`
        fixed top-0 left-0 right-0 z-50 px-4 py-3
        flex items-center gap-3
        ${transparent ? 'bg-transparent' : 'glass'}
        safe-top
      `}
    >
      {showBack && (
        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={handleBack}
          className="p-2 rounded-full hover:bg-white/10 transition-colors"
        >
          <ChevronLeft size={24} className="text-text-primary" />
        </motion.button>
      )}

      <div className="flex-1 min-w-0">
        {title && (
          <h1 className="text-lg font-bold text-text-primary truncate">{title}</h1>
        )}
        {selectedCity && !title && (
          <div className="flex items-center gap-1 text-text-primary">
            <MapPin size={16} className="text-primary" />
            <span className="font-medium">{selectedCity.name}</span>
          </div>
        )}
      </div>

      <div className="w-10" />
    </motion.header>
  );
};
