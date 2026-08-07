export type POIType = 'spot' | 'hotel' | 'restaurant';

export interface DataSourceReference {
  sourceId: string;
  externalId?: string;
  url?: string;
  license?: string;
  attribution?: string;
  importedAt?: string;
  verifiedAt?: string;
}

export interface POI {
  id: string;
  cityId: string;
  name: string;
  type: POIType;
  description: string;
  images: string[];
  rating: number;
  price: number;
  address: string;
  hours?: string;
  phone?: string;
  tags: string[];
  platformTags: string[];
  latitude: number;
  longitude: number;
  duration?: number;
  ratingSource?: 'unrated' | string;
  priceUnknown?: boolean;
  priceEstimated?: boolean;
  osmId?: string;
  wikidataId?: string;
  dataSources?: string[];
  sourceRefs?: DataSourceReference[];
  verificationStatus?: 'verified' | 'open-data' | 'needs-review';
  priceStatus?: 'live' | 'reference' | 'estimated' | 'unknown' | 'needs-review';
  imageStatus?: 'verified' | 'placeholder' | 'user-uploaded';
  imageVerified?: boolean;
  imagePlaceholder?: boolean;
  reviews?: Review[];
  starRating?: number;
  cuisine?: string;
  signatureDishes?: string[];
}

export interface Spot extends POI {
  type: 'spot';
  ticketPrice?: number;
  bestTime?: string;
}

export interface Hotel extends POI {
  type: 'hotel';
  starRating?: number;
  roomTypes?: string[];
}

export interface Restaurant extends POI {
  type: 'restaurant';
  cuisine: string;
  signatureDishes?: string[];
}

export interface Review {
  id: string;
  platform: 'xiaohongshu' | 'douyin' | 'dianping';
  author: string;
  avatar: string;
  rating: number;
  content: string;
  date: string;
  likes: number;
  userId?: number;
  sourceUrl?: string;
  isSynthetic?: boolean;
}
