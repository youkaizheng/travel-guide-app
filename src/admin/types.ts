export type AdminUserStatus = 'active' | 'restricted' | 'banned';
export type AdminPlaceType = 'spot' | 'hotel' | 'restaurant';
export type ModerationStatus = 'pending' | 'approved' | 'rejected' | 'blocked';

export interface OverviewData {
  metrics: {
    users: number;
    trips: number;
    cities: number;
    places: number;
    pending: number;
    syncIssues: number;
  };
  trend: Array<{ date: string; trips: number; content: number }>;
  content: { spots: number; hotels: number; restaurants: number };
  quality: { missingCoordinates: number; missingImages: number; priceAnomalies: number };
  moderation: { comments: number; photos: number };
  cityRanking: Array<{ id: string; name: string; province?: string; places: number }>;
  system: Array<{ name: string; status: 'normal' | 'warning' | 'error' }>;
}

export interface AdminUser {
  id: number;
  username: string;
  email: string;
  avatar: string;
  role: 'admin' | 'user';
  status: AdminUserStatus;
  joinedAt: string | null;
  lastLoginAt: string | null;
  tripCount: number;
  footprints: number;
  contributions: number;
}

export interface AdminCity {
  id: string;
  name: string;
  province?: string;
  counts: Record<AdminPlaceType, number>;
}

export interface AdminPlace {
  id: string;
  cityId: string;
  name: string;
  address?: string;
  image?: string;
  images?: string[];
  type: AdminPlaceType;
  rating?: number;
  price?: number;
  latitude?: number;
  longitude?: number;
  openingHours?: string;
  photoCount: number;
  commentCount: number;
  qualityScore: number;
  adminStatus: 'active' | 'offline';
  imageStatus?: string;
  verificationStatus?: string;
  description?: string;
  hours?: string;
  phone?: string;
  cuisine?: string;
}

export interface AdminSettings {
  siteName: string;
  siteAnnouncement: string;
  registrationEnabled: boolean;
  maintenanceMode: boolean;
  autoApproveSafeComments: boolean;
  requirePhotoReview: boolean;
  maxUploadSizeMb: number;
  defaultRecommendedDays: number;
  defaultBudgetLevel: 'budget' | 'economy' | 'premium' | 'luxury';
  updatedAt?: string;
}

export interface BulkImportResult {
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  errors: string[];
}

export interface ModerationItem {
  id: string;
  kind: 'comment' | 'photo';
  poiId: string;
  userId: number;
  username: string;
  userAvatar?: string;
  content?: string;
  rating?: number;
  imageData?: string;
  createdAt: string;
  moderationStatus: ModerationStatus;
  moderationMethod?: 'automatic' | 'manual-review' | 'manual';
  riskScore?: number;
  riskLevel?: 'low' | 'uncertain' | 'medium' | 'high';
  moderationReasons?: string[];
  place?: { id: string; name: string; type: AdminPlaceType; address?: string } | null;
}
