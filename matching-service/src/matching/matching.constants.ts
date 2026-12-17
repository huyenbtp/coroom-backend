import { SleepSchedule } from '../generated/prisma/enums.js';
import type { MatchingWeights } from './matching.types.js';

export const DEFAULT_MATCHING_WEIGHTS: Readonly<MatchingWeights> = {
  budget: 0.25,
  cleanliness: 0.15,
  sleepSchedule: 0.1,
  noiseTolerance: 0.1,
  guestFrequency: 0.1,
  socialLevel: 0.1,
  smoking: 0.05,
  pet: 0.1,
  cooking: 0.05,
};

export const DEFAULT_BUDGET_TOLERANCE_VND = 500_000;
export const TOP_MATCHES_LIMIT = 50;
export const MAX_MATCH_HIGHLIGHTS = 3;
export const HIGHLIGHT_SCORE_THRESHOLD = 0.8;

export const SLEEP_SCHEDULE_RANK: Readonly<Record<SleepSchedule, number>> = {
  [SleepSchedule.EARLY_BIRD]: 0,
  [SleepSchedule.NORMAL]: 1,
  [SleepSchedule.NIGHT_OWL]: 2,
};
