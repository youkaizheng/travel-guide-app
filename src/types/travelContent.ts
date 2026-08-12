export interface TravelContentSource {
  id: string;
  name: string;
  url: string;
  license?: string;
  attribution?: string;
}

export interface TravelGuideArticle {
  id: string;
  title: string;
  summary: string;
  tags: string[];
  placeIds: string[];
  source: TravelContentSource;
  collectedAt?: string;
}

export interface CityTravelContent {
  cityId: string;
  cityName: string;
  recommendedDays: number;
  recommendations: {
    highlights: string[];
    restaurants: string[];
    stays: string[];
  };
  guides: TravelGuideArticle[];
  imageSources: Array<{
    poiId: string;
    poiName: string;
    source: TravelContentSource;
  }>;
}
