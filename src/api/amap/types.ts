export interface AmapSearchResponse {
  status: string;
  info: string;
  count: string;
  pois?: AmapPOI[];
}

export interface AmapPOI {
  id: string;
  name: string;
  type: string;
  typecode: string;
  address: string;
  location: string;
  tel: string;
  pcode: string;
  citycode: string;
  adcode: string;
  business_area: string;
  rating: string;
  cost: string;
  photos?: { url: string; title: string }[];
}

export interface AmapGeocodeResponse {
  status: string;
  info: string;
  count: string;
  geocodes?: {
    formatted_address: string;
    location: string;
    adcode: string;
    city: string;
    district: string;
  }[];
}
