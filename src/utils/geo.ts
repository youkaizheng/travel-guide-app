export const haversineDistance = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number => {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) *
    Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

export interface GeoPoint {
  lat: number;
  lng: number;
}

export const simpleGridCluster = (
  points: (GeoPoint & { id: string })[],
  gridSizeKm: number = 2
): string[][] => {
  if (points.length === 0) return [];

  const clusters: Map<string, string[]> = new Map();

  points.forEach((point) => {
    const gridLat = Math.floor(point.lat / (gridSizeKm / 111));
    const gridLng = Math.floor(point.lng / (gridSizeKm / (111 * Math.cos(point.lat * Math.PI / 180))));
    const key = `${gridLat},${gridLng}`;

    if (!clusters.has(key)) {
      clusters.set(key, []);
    }
    clusters.get(key)!.push(point.id);
  });

  return Array.from(clusters.values());
};

export const getCenterPoint = (points: GeoPoint[]): GeoPoint => {
  if (points.length === 0) return { lat: 0, lng: 0 };
  const avgLat = points.reduce((sum, p) => sum + p.lat, 0) / points.length;
  const avgLng = points.reduce((sum, p) => sum + p.lng, 0) / points.length;
  return { lat: avgLat, lng: avgLng };
};
