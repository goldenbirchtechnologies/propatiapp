export const reviewCategories = [
  'cleanliness',
  'accuracy',
  'checkIn',
  'communication',
  'location',
  'value',
] as const;

export type ReviewCategory = (typeof reviewCategories)[number];
export const reviewLength = 2000;
export const reviewPageSize = 6;

export interface GuestReview {
  id: string;
  firstName: string;
  rating: number;
  comment: string;
  createdAt: string;
  nights: number;
}

export interface StayReviews {
  count: number;
  average: number | null;
  distribution: number[];
  categories: Record<ReviewCategory, number | null>;
  reviews: GuestReview[];
  eligibleStays: { id: string; checkIn: string; checkOut: string }[];
}
