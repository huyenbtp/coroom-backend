import type {
  Gender,
  GenderPreference,
  PetType,
  RoommateProfile,
  SleepSchedule,
} from '../generated/prisma/client.js';

export interface MatchingProfileInput {
  id: string;
  userId: string;
  budgetMin: number;
  budgetMax: number;
  moveInDate: Date | null;
  gender: Gender;
  genderPreference: GenderPreference;
  smoking: boolean;
  acceptsSmoking: boolean;
  petFriendly: boolean;
  petType: PetType;
  cleanlinessLevel: number;
  cooks: boolean;
  guestFrequency: number;
  socialLevel: number;
  noiseTolerance: number;
  sleepSchedule: SleepSchedule;
  provinceName: string;
  wardName: string;
  isFinding: boolean;
  updatedAt: Date;
}

export interface MatchingWeights {
  budget: number;
  cleanliness: number;
  sleepSchedule: number;
  noiseTolerance: number;
  guestFrequency: number;
  socialLevel: number;
  smoking: number;
  pet: number;
  cooking: number;
}

export type DealbreakerCode =
  | 'SAME_USER'
  | 'NOT_FINDING'
  | 'DIFFERENT_LOCATION'
  | 'GENDER_MISMATCH'
  | 'SMOKING_INCOMPATIBLE'
  | 'PET_INCOMPATIBLE'
  | 'BUDGET_OUT_OF_RANGE';

export type MatchHighlightCode =
  | 'BUDGET_OVERLAP'
  | 'SIMILAR_CLEANLINESS'
  | 'SAME_SLEEP_SCHEDULE'
  | 'COMPATIBLE_NOISE'
  | 'COMPATIBLE_GUESTS'
  | 'SIMILAR_SOCIAL_LEVEL'
  | 'NON_SMOKING_MATCH'
  | 'PET_FRIENDLY_MATCH'
  | 'BOTH_COOK';

export interface MatchBreakdown {
  budget: number;
  cleanliness: number;
  sleepSchedule: number;
  noiseTolerance: number;
  guestFrequency: number;
  socialLevel: number;
  smoking: number;
  pet: number;
  cooking: number;
}

export interface MatchingOptions {
  budgetTolerance?: number;
  strictBudget?: boolean;
  weights?: MatchingWeights;
}

export interface DealbreakerEvaluation {
  passed: boolean;
  failedDealbreakers: DealbreakerCode[];
}

export interface MatchCompatibilityResult {
  isCompatible: boolean;
  failedDealbreakers: DealbreakerCode[];
  score: number;
  exactScore: number;
  breakdown: MatchBreakdown;
  matchedHighlights: MatchHighlightCode[];
}

export interface RankedMatchItem {
  profile: RoommateProfile;
  score: number;
  matchedHighlights: MatchHighlightCode[];
  updatedAt: Date;
}

export interface PaginatedMatchRecommendations {
  data: RankedMatchItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
