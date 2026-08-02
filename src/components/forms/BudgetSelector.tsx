import React from 'react';
import { motion } from 'framer-motion';
import { Backpack, Coffee, Hotel, Crown } from 'lucide-react';
import type { BudgetLevel } from '../../types/guide';
import { BUDGET_LEVELS } from '../../constants/budget';

interface BudgetSelectorProps {
  value: BudgetLevel | null;
  onChange: (level: BudgetLevel) => void;
}

const iconMap = {
  Backpack,
  Coffee,
  Hotel,
  Crown,
};

export const BudgetSelector: React.FC<BudgetSelectorProps> = ({ value, onChange }) => {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-bold text-text-primary">选择预算等级</h3>
      <div className="grid grid-cols-2 gap-3">
        {BUDGET_LEVELS.map((budget) => {
          const Icon = iconMap[budget.icon as keyof typeof iconMap] || Coffee;
          const isSelected = value === budget.id;

          return (
            <motion.button
              key={budget.id}
              whileTap={{ scale: 0.97 }}
              onClick={() => onChange(budget.id)}
              className={`
                p-4 rounded-2xl border-2 text-left transition-all duration-300 relative
                ${isSelected
                  ? 'border-primary bg-primary/10 shadow-lg shadow-primary/20'
                  : 'border-white/10 bg-white/5 hover:border-primary/50 hover:bg-white/10 hover:shadow-[0_0_30px_rgba(124,58,237,0.15),0_15px_40px_rgba(0,0,0,0.4)]'
                }
              `}
            >
              <div className="flex items-center gap-2 mb-2">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: budget.bgColor }}
                >
                  <Icon size={20} style={{ color: budget.color }} />
                </div>
                <div>
                  <div className="font-bold text-text-primary">{budget.name}</div>
                  <div className="text-xs text-text-muted">
                    日均{budget.dailyMin}-{budget.dailyMax === 99999 ? '1000+' : budget.dailyMax}元
                  </div>
                </div>
              </div>
              <div className="text-xs text-text-secondary space-y-0.5">
                <div>住：{budget.hotelStandard}</div>
                <div>吃：{budget.foodStandard}</div>
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};
