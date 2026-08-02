export interface PlaceComment {
  id: string;
  poiId: string;
  userId: number;
  username: string;
  userAvatar?: string;
  rating: number;
  content: string;
  createdAt: string;
}
