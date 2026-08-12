import type { POI } from './poi';
import type { TravelContentSource } from './travelContent';

export type BudgetLevel = 'budget' | 'economy' | 'premium' | 'luxury';

export type TransportMode = 'walking' | 'transit' | 'driving' | 'estimated';
export type BookingStatus = 'none' | 'needed' | 'booked';
export type TripRole = 'owner' | 'editor' | 'viewer';

export interface RoutePoint {
  longitude: number;
  latitude: number;
}

export interface TravelSegment {
  id: string;
  day: number;
  fromPoiId: string;
  toPoiId: string;
  mode: TransportMode;
  distanceMeters: number;
  durationMinutes: number;
  path?: RoutePoint[];
  estimated?: boolean;
  updatedAt: string;
}

export interface TimeSlot {
  time: string;
  label: string;
  poi: POI;
  durationMinutes?: number;
  note?: string;
  bookingStatus?: BookingStatus;
  locked?: boolean;
}

export interface DayPlan {
  day: number;
  date: string;
  slots: TimeSlot[];
  estimatedCost: number;
  note?: string;
  travelSegments?: TravelSegment[];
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
  title?: string;
  startDate?: string;
  endDate?: string;
  travelers?: number;
  transportPreference?: Exclude<TransportMode, 'estimated'>;
  version?: number;
  updatedAt?: string;
  unscheduledItems?: TimeSlot[];
  sourceCitations?: TravelContentSource[];
}

export interface TripMember {
  userId: number;
  username: string;
  avatar?: string;
  role: TripRole;
}

export interface ImportCandidate {
  id: string;
  name: string;
  type: POI['type'];
  cityId?: string;
  matchedPoi?: POI;
  selected: boolean;
  sourceText?: string;
}

export interface ImportDraft {
  id: string;
  title: string;
  sourceType: 'text' | 'url' | 'image';
  sourceUrl?: string;
  cityId?: string;
  days?: number;
  candidates: ImportCandidate[];
  warnings: string[];
}

export interface GuidePreferences {
  cityId: string;
  days: number;
  budgetLevel: BudgetLevel;
  interests: string[];
  selectedPoiIds?: string[];
}
