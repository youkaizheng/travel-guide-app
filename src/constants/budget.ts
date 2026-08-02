import type { BudgetLevel } from '../types/guide';

export interface BudgetConfig {
  id: BudgetLevel;
  name: string;
  icon: string;
  dailyMin: number;
  dailyMax: number;
  color: string;
  bgColor: string;
  hotelStandard: string;
  foodStandard: string;
  transportStandard: string;
}

export const BUDGET_LEVELS: BudgetConfig[] = [
  {
    id: 'budget',
    name: '穷游路线',
    icon: 'Backpack',
    dailyMin: 0,
    dailyMax: 200,
    color: '#4ECDC4',
    bgColor: 'rgba(78, 205, 196, 0.1)',
    hotelStandard: '青旅床位 / 低价民宿',
    foodStandard: '街边小吃、快餐',
    transportStandard: '公共交通为主',
  },
  {
    id: 'economy',
    name: '经济舒适',
    icon: 'Coffee',
    dailyMin: 200,
    dailyMax: 500,
    color: '#45B7D1',
    bgColor: 'rgba(69, 183, 209, 0.1)',
    hotelStandard: '经济型酒店 / 精品民宿',
    foodStandard: '大众餐厅、连锁餐饮',
    transportStandard: '公共交通 + 偶尔打车',
  },
  {
    id: 'premium',
    name: '品质享受',
    icon: 'Hotel',
    dailyMin: 500,
    dailyMax: 1000,
    color: '#FF6B35',
    bgColor: 'rgba(255, 107, 53, 0.1)',
    hotelStandard: '四星酒店 / 设计师民宿',
    foodStandard: '特色餐厅、网红店',
    transportStandard: '打车 / 包车为主',
  },
  {
    id: 'luxury',
    name: '奢华体验',
    icon: 'Crown',
    dailyMin: 1000,
    dailyMax: 99999,
    color: '#9B59B6',
    bgColor: 'rgba(155, 89, 182, 0.1)',
    hotelStandard: '五星酒店 / 度假村',
    foodStandard: '高端餐厅、私厨',
    transportStandard: '专车 / 租车自驾',
  },
];

export const getBudgetConfig = (level: BudgetLevel): BudgetConfig => {
  return BUDGET_LEVELS.find(b => b.id === level) || BUDGET_LEVELS[1];
};

export const INTEREST_TAGS = [
  { id: 'nature', name: '自然风光', icon: 'Mountain' },
  { id: 'history', name: '历史古迹', icon: 'Landmark' },
  { id: 'checkin', name: '网红打卡', icon: 'Camera' },
  { id: 'food', name: '美食探店', icon: 'UtensilsCrossed' },
  { id: 'family', name: '亲子游乐', icon: 'Baby' },
  { id: 'shopping', name: '购物天堂', icon: 'ShoppingBag' },
  { id: 'art', name: '文艺小资', icon: 'Palette' },
  { id: 'outdoor', name: '户外探险', icon: 'Tent' },
];
