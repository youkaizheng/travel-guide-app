export interface City {
  id: string;
  name: string;
  pinyin: string;
  province: string;
  region: 'north' | 'east' | 'south' | 'southwest' | 'northwest' | 'northeast';
  tags: string[];
  imageUrl: string;
  description: string;
  recommendedDays: number;
  bestSeason: string;
  latitude: number;
  longitude: number;
  imageAttribution?: string;
  imageLicense?: string;
  imageSourceUrl?: string;
  coordinateSource?: string;
  coordinateSourceId?: string;
  coordinateVerifiedAt?: string;
}
