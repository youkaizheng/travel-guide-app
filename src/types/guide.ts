import type { POI } from './poi';

export type BudgetLevel = 'budget' | 'economy' | 'premium' | 'luxury';

export interface TimeSlot {
  time: string;
  label: string;
  poi: POI;
}

export interface DayPlan {
  day: number;
  date: string;
  slots: TimeSlot[];
  estimatedCost: number;
}

export interface Guide {
  id: string;
  cityId: string;
  cityName: string;
  days: number;
  budgetLevel: BudgetLevel;
  interests: string[];
  dayPlans: DayPlan[];
  totalEstimatedCost: number;
  createdAt: string;
}

export interface GuidePreferences {
  cityId: string;
  days: number;
  budgetLevel: BudgetLevel;
  interests: string[];
  selectedPoiIds?: string[];
}
