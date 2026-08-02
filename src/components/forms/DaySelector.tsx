import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Calendar, Pencil, Check, X } from 'lucide-react';

interface DaySelectorProps {
  value: number;
  onChange: (days: number) => void;
}

const presetDays = [1, 2, 3, 4, 5, 6, 7];

export const DaySelector: React.FC<DaySelectorProps> = ({ value, onChange }) => {
  const [isCustomEditing, setIsCustomEditing] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync custom input when value changes externally
  useEffect(() => {
    if (value > 7 && !isCustomEditing) {
      setCustomInput(String(value));
    }
  }, [value, isCustomEditing]);

  // Auto-focus input when entering edit mode
  useEffect(() => {
    if (isCustomEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isCustomEditing]);

  const handleConfirmCustom = () => {
    const num = parseInt(customInput, 10);
    if (num >= 1 && num <= 365) {
      onChange(num);
    } else if (customInput === '') {
      // If empty, keep previous value
    }
    setIsCustomEditing(false);
  };

  const handleStartCustom = () => {
    setCustomInput(value > 7 ? String(value) : '8');
    setIsCustomEditing(true);
  };

  const handleCancelCustom = () => {
    setIsCustomEditing(false);
    setCustomInput(value > 7 ? String(value) : '8');
  };

  const isCustomSelected = value > 7;

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-bold text-white">计划游玩几天？</h3>
      <div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide">
        {/* Preset day buttons 1-7 */}
        {presetDays.map((day) => (
          <motion.button
            key={day}
            whileTap={{ scale: 0.95 }}
            onClick={() => onChange(day)}
            className={`
              flex-shrink-0 w-20 h-24 rounded-2xl flex flex-col items-center justify-center gap-2
              transition-all duration-300 border-2 relative
              ${value === day
                ? 'bg-primary text-white border-primary shadow-lg shadow-primary/30'
                : 'bg-white/5 text-white/70 border-white/10 hover:border-primary/50 hover:bg-white/10 hover:shadow-[0_0_30px_rgba(124,58,237,0.15),0_15px_40px_rgba(0,0,0,0.4)]'
              }
            `}
          >
            <Calendar size={20} />
            <span className="text-2xl font-bold">{day}</span>
            <span className="text-xs">天</span>
          </motion.button>
        ))}

        {/* Custom day input */}
        {isCustomEditing ? (
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="flex-shrink-0 w-28 h-24 rounded-2xl flex flex-col items-center justify-center gap-1
              bg-primary text-white border-2 border-primary shadow-lg shadow-primary/30 relative"
          >
            <Calendar size={20} />
            <div className="flex items-center gap-1">
              <input
                ref={inputRef}
                type="number"
                min={1}
                max={365}
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleConfirmCustom();
                  if (e.key === 'Escape') handleCancelCustom();
                }}
                className="w-12 text-center text-2xl font-bold bg-transparent outline-none text-white [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <span className="text-sm">天</span>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleConfirmCustom}
                className="p-1 rounded-full bg-white/20 hover:bg-white/30 transition-colors"
              >
                <Check size={12} />
              </button>
              <button
                onClick={handleCancelCustom}
                className="p-1 rounded-full bg-white/20 hover:bg-white/30 transition-colors"
              >
                <X size={12} />
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.button
            key="custom"
            whileTap={{ scale: 0.95 }}
            onClick={handleStartCustom}
            className={`
              flex-shrink-0 w-20 h-24 rounded-2xl flex flex-col items-center justify-center gap-2
              transition-all duration-300 border-2 relative group
              ${isCustomSelected
                ? 'bg-primary text-white border-primary shadow-lg shadow-primary/30'
                : 'bg-white/5 text-white/70 border-white/10 hover:border-primary/50 hover:bg-white/10 hover:shadow-[0_0_30px_rgba(124,58,237,0.15),0_15px_40px_rgba(0,0,0,0.4)]'
              }
            `}
          >
            <Calendar size={20} />
            <div className="flex items-center gap-1">
              <span className="text-2xl font-bold">{isCustomSelected ? value : '8+'}</span>
              <Pencil size={12} className="opacity-60 group-hover:opacity-100 transition-opacity" />
            </div>
            <span className="text-xs">
              {isCustomSelected ? '天（自定义）' : '自定义'}
            </span>
          </motion.button>
        )}
      </div>
      <p className="text-sm text-white/50">
        {value >= 8
          ? `游玩${value}天，建议安排${Math.min(value * 2, 30)}个景点左右`
          : `游玩${value}天，建议安排${value * 2}个景点左右`
        }
      </p>
    </div>
  );
};
