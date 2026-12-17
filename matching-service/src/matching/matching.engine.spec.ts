import { describe, expect, it } from 'vitest';
import {
  Gender,
  GenderPreference,
  PetType,
  SleepSchedule,
} from '../generated/prisma/enums.js';
import {
  DEFAULT_MATCHING_WEIGHTS,
  MAX_MATCH_HIGHLIGHTS,
} from './matching.constants.js';
import { MatchingEngine } from './matching.engine.js';
import type { MatchingProfileInput } from './matching.types.js';

function createProfile(
  overrides: Partial<MatchingProfileInput> = {},
): MatchingProfileInput {
  return {
    id: 'profile-a',
    userId: 'user-a',
    budgetMin: 2_000_000,
    budgetMax: 4_000_000,
    moveInDate: new Date('2026-09-01T00:00:00.000Z'),
    gender: Gender.MALE,
    genderPreference: GenderPreference.ANY,
    smoking: false,
    acceptsSmoking: false,
    petFriendly: true,
    petType: PetType.NONE,
    cleanlinessLevel: 4,
    cooks: true,
    guestFrequency: 2,
    socialLevel: 3,
    noiseTolerance: 3,
    sleepSchedule: SleepSchedule.NORMAL,
    provinceName: 'TP. Hồ Chí Minh',
    wardName: 'Phường Bến Nghé',
    isFinding: true,
    updatedAt: new Date('2026-08-01T00:00:00.000Z'),
    ...overrides,
  };
}

describe('MatchingEngine', () => {
  const engine = new MatchingEngine();

  it('has default weights summing to 1.0', () => {
    const sum = Object.values(DEFAULT_MATCHING_WEIGHTS).reduce(
      (acc, w) => acc + w,
      0,
    );
    expect(sum).toBeCloseTo(1, 10);
  });

  it('returns 100% score and max 3 highlights for identical compatible profiles', () => {
    const a = createProfile();
    const b = createProfile({ id: 'profile-b', userId: 'user-b' });

    const result = engine.calculateCompatibility(a, b);

    expect(result.isCompatible).toBe(true);
    expect(result.failedDealbreakers).toEqual([]);
    expect(result.score).toBe(100);
    expect(result.exactScore).toBe(100);
    expect(result.breakdown).toEqual({
      budget: 100,
      cleanliness: 100,
      sleepSchedule: 100,
      noiseTolerance: 100,
      guestFrequency: 100,
      socialLevel: 100,
      smoking: 100,
      pet: 100,
      cooking: 100,
    });
    expect(result.matchedHighlights.length).toBeLessThanOrEqual(
      MAX_MATCH_HIGHLIGHTS,
    );
    expect(result.matchedHighlights).toEqual([
      'BUDGET_OVERLAP',
      'SIMILAR_CLEANLINESS',
      'SAME_SLEEP_SCHEDULE',
    ]);
  });

  describe('evaluateDealbreakers', () => {
    it('flags DIFFERENT_LOCATION when provinceName or wardName differs', () => {
      const a = createProfile();
      const diffWard = createProfile({
        id: 'profile-b',
        userId: 'user-b',
        wardName: 'Phường Đa Kao',
      });
      const diffProvince = createProfile({
        id: 'profile-c',
        userId: 'user-c',
        provinceName: 'Hà Nội',
      });

      expect(engine.evaluateDealbreakers(a, diffWard).failedDealbreakers).toContain(
        'DIFFERENT_LOCATION',
      );
      expect(
        engine.evaluateDealbreakers(a, diffProvince).failedDealbreakers,
      ).toContain('DIFFERENT_LOCATION');
    });

    it('matches location case-insensitively and ignores extra whitespace', () => {
      const a = createProfile({
        provinceName: '  TP. Hồ Chí Minh ',
        wardName: 'Phường   Bến Nghé',
      });
      const b = createProfile({
        id: 'profile-b',
        userId: 'user-b',
        provinceName: 'tp. hồ chí minh',
        wardName: 'phường bến nghé',
      });

      expect(engine.evaluateDealbreakers(a, b).passed).toBe(true);
    });

    it('enforces mutual gender preference', () => {
      const a = createProfile({
        gender: Gender.MALE,
        genderPreference: GenderPreference.ANY,
      });
      const b = createProfile({
        id: 'profile-b',
        userId: 'user-b',
        gender: Gender.FEMALE,
        genderPreference: GenderPreference.FEMALE,
      });

      const evalResult = engine.evaluateDealbreakers(a, b);
      expect(evalResult.passed).toBe(false);
      expect(evalResult.failedDealbreakers).toContain('GENDER_MISMATCH');
    });

    it('enforces mutual smoking compatibility', () => {
      const a = createProfile({ smoking: false, acceptsSmoking: false });
      const b = createProfile({
        id: 'profile-b',
        userId: 'user-b',
        smoking: true,
        acceptsSmoking: true,
      });

      const evalResult = engine.evaluateDealbreakers(a, b);
      expect(evalResult.passed).toBe(false);
      expect(evalResult.failedDealbreakers).toContain('SMOKING_INCOMPATIBLE');
    });

    it('enforces mutual pet compatibility', () => {
      const a = createProfile({ petFriendly: false, petType: PetType.NONE });
      const b = createProfile({
        id: 'profile-b',
        userId: 'user-b',
        petFriendly: true,
        petType: PetType.CAT,
      });

      const evalResult = engine.evaluateDealbreakers(a, b);
      expect(evalResult.passed).toBe(false);
      expect(evalResult.failedDealbreakers).toContain('PET_INCOMPATIBLE');
    });

    it('checks budget tolerance and strictBudget flag', () => {
      const a = createProfile({ budgetMin: 2_000_000, budgetMax: 3_000_000 });
      const nearCandidate = createProfile({
        id: 'profile-b',
        userId: 'user-b',
        budgetMin: 3_300_000,
        budgetMax: 4_500_000,
      });
      const farCandidate = createProfile({
        id: 'profile-c',
        userId: 'user-c',
        budgetMin: 4_000_000,
        budgetMax: 5_000_000,
      });

      expect(engine.evaluateDealbreakers(a, nearCandidate).passed).toBe(true);
      expect(
        engine.evaluateDealbreakers(a, nearCandidate, { strictBudget: true })
          .failedDealbreakers,
      ).toContain('BUDGET_OUT_OF_RANGE');
      expect(
        engine.evaluateDealbreakers(a, farCandidate).failedDealbreakers,
      ).toContain('BUDGET_OUT_OF_RANGE');
    });
  });

  describe('criterion formulas', () => {
    it('uses 0.5 + 0.5 * overlapCoeff for overlapping budgets and linear decay within tolerance', () => {
      const a = createProfile({ budgetMin: 2_000_000, budgetMax: 4_000_000 });
      // Overlap = 1M, minWidth = 2M -> overlapCoeff = 0.5 -> 0.5 + 0.5 * 0.5 = 0.75 (75)
      const partial = createProfile({
        id: 'profile-b',
        userId: 'user-b',
        budgetMin: 3_000_000,
        budgetMax: 5_000_000,
      });
      expect(engine.calculateCompatibility(a, partial).breakdown.budget).toBe(
        75,
      );

      // Contained range: [2.5M, 3.5M] inside [2M, 4M] -> overlapCoeff = 1.0 -> 100
      const contained = createProfile({
        id: 'profile-c',
        userId: 'user-c',
        budgetMin: 2_500_000,
        budgetMax: 3_500_000,
      });
      expect(engine.calculateCompatibility(a, contained).breakdown.budget).toBe(
        100,
      );

      // Point budget inside range -> minWidth = 0 -> 100
      const point = createProfile({
        id: 'profile-d',
        userId: 'user-d',
        budgetMin: 3_000_000,
        budgetMax: 3_000_000,
      });
      expect(engine.calculateCompatibility(a, point).breakdown.budget).toBe(
        100,
      );

      // Gap = 250k out of 500k tolerance -> 0.3 * (1 - 0.5) = 0.15 (15)
      const nearGap = createProfile({
        id: 'profile-e',
        userId: 'user-e',
        budgetMin: 4_250_000,
        budgetMax: 5_500_000,
      });
      expect(engine.calculateCompatibility(a, nearGap).breakdown.budget).toBe(
        15,
      );
    });

    it('scores sleepSchedule diff 0 -> 100, diff 1 -> 70, diff 2 -> 30', () => {
      const early = createProfile({ sleepSchedule: SleepSchedule.EARLY_BIRD });
      const normal = createProfile({
        id: 'profile-b',
        userId: 'user-b',
        sleepSchedule: SleepSchedule.NORMAL,
      });
      const night = createProfile({
        id: 'profile-c',
        userId: 'user-c',
        sleepSchedule: SleepSchedule.NIGHT_OWL,
      });

      expect(
        engine.calculateCompatibility(early, normal).breakdown.sleepSchedule,
      ).toBe(70);
      expect(
        engine.calculateCompatibility(early, night).breakdown.sleepSchedule,
      ).toBe(30);
    });

    it('applies asymmetric cleanliness penalty when requester is cleaner than candidate', () => {
      const clean = createProfile({ cleanlinessLevel: 5 });
      const messy = createProfile({
        id: 'profile-b',
        userId: 'user-b',
        cleanlinessLevel: 3,
      });

      // A -> B: base 1 - 2/4 = 0.5, penalty 0.05 * 2 = 0.1 -> 0.40 (40)
      expect(
        engine.calculateCompatibility(clean, messy).breakdown.cleanliness,
      ).toBe(40);
      // B -> A: base 1 - 2/4 = 0.5, no penalty -> 0.50 (50)
      expect(
        engine.calculateCompatibility(messy, clean).breakdown.cleanliness,
      ).toBe(50);
    });

    it('combines guestFrequency similarity with cross-compatibility against requester noiseTolerance', () => {
      const quiet = createProfile({ noiseTolerance: 1, guestFrequency: 1 });
      const party = createProfile({
        id: 'profile-b',
        userId: 'user-b',
        noiseTolerance: 5,
        guestFrequency: 5,
      });

      // A -> B: similarity = 0, crossCompat = 1 - (5 - 1)/4 = 0 -> 0
      expect(
        engine.calculateCompatibility(quiet, party).breakdown.guestFrequency,
      ).toBe(0);
      // B -> A: similarity = 0, crossCompat = 1 (1 <= 5) -> 0.4 * 1 = 40
      expect(
        engine.calculateCompatibility(party, quiet).breakdown.guestFrequency,
      ).toBe(40);
    });

    it('computes pure weighted sum without geometric mean and ignores moveInDate', () => {
      const a = createProfile({
        moveInDate: new Date('2026-01-01T00:00:00.000Z'),
        cooks: true,
        sleepSchedule: SleepSchedule.EARLY_BIRD,
      });
      const b = createProfile({
        id: 'profile-b',
        userId: 'user-b',
        moveInDate: new Date('2027-01-01T00:00:00.000Z'),
        cooks: false, // 0.5 * 0.05 = 0.025 (loss 0.025)
        sleepSchedule: SleepSchedule.NIGHT_OWL, // 0.3 * 0.10 = 0.03 (loss 0.07)
      });

      // Expected: 1 - 0.025 - 0.07 = 0.905 -> 90.5 -> 91
      const result = engine.calculateCompatibility(a, b);
      expect(result.exactScore).toBeCloseTo(90.5, 4);
      expect(result.score).toBe(91);
    });
  });
});
