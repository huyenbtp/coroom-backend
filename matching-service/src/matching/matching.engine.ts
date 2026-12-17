import { Injectable } from '@nestjs/common';
import {
  GenderPreference,
  PetType,
} from '../generated/prisma/enums.js';
import {
  DEFAULT_BUDGET_TOLERANCE_VND,
  DEFAULT_MATCHING_WEIGHTS,
  HIGHLIGHT_SCORE_THRESHOLD,
  MAX_MATCH_HIGHLIGHTS,
  SLEEP_SCHEDULE_RANK,
} from './matching.constants.js';
import type {
  DealbreakerCode,
  DealbreakerEvaluation,
  MatchBreakdown,
  MatchCompatibilityResult,
  MatchHighlightCode,
  MatchingOptions,
  MatchingProfileInput,
  MatchingWeights,
} from './matching.types.js';

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function normalizeLocation(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

@Injectable()
export class MatchingEngine {
  evaluateDealbreakers(
    requester: MatchingProfileInput,
    candidate: MatchingProfileInput,
    options?: MatchingOptions,
  ): DealbreakerEvaluation {
    const failedDealbreakers: DealbreakerCode[] = [];

    if (requester.userId === candidate.userId) {
      failedDealbreakers.push('SAME_USER');
    }

    if (!candidate.isFinding) {
      failedDealbreakers.push('NOT_FINDING');
    }

    const sameProvince =
      normalizeLocation(requester.provinceName) ===
      normalizeLocation(candidate.provinceName);
    const sameWard =
      normalizeLocation(requester.wardName) ===
      normalizeLocation(candidate.wardName);
    if (!sameProvince || !sameWard) {
      failedDealbreakers.push('DIFFERENT_LOCATION');
    }

    const requesterAcceptsGender =
      requester.genderPreference === GenderPreference.ANY ||
      (requester.genderPreference as string) === (candidate.gender as string);
    const candidateAcceptsGender =
      candidate.genderPreference === GenderPreference.ANY ||
      (candidate.genderPreference as string) === (requester.gender as string);
    if (!requesterAcceptsGender || !candidateAcceptsGender) {
      failedDealbreakers.push('GENDER_MISMATCH');
    }

    const smokingIncompatible =
      (requester.smoking && !candidate.acceptsSmoking) ||
      (candidate.smoking && !requester.acceptsSmoking);
    if (smokingIncompatible) {
      failedDealbreakers.push('SMOKING_INCOMPATIBLE');
    }

    const petIncompatible =
      (requester.petType !== PetType.NONE && !candidate.petFriendly) ||
      (candidate.petType !== PetType.NONE && !requester.petFriendly);
    if (petIncompatible) {
      failedDealbreakers.push('PET_INCOMPATIBLE');
    }

    const tolerance = this.resolveBudgetTolerance(options);
    const overlapStart = Math.max(requester.budgetMin, candidate.budgetMin);
    const overlapEnd = Math.min(requester.budgetMax, candidate.budgetMax);
    if (overlapStart - overlapEnd > tolerance) {
      failedDealbreakers.push('BUDGET_OUT_OF_RANGE');
    }

    return {
      passed: failedDealbreakers.length === 0,
      failedDealbreakers,
    };
  }

  calculateCompatibility(
    requester: MatchingProfileInput,
    candidate: MatchingProfileInput,
    options?: MatchingOptions,
  ): MatchCompatibilityResult {
    const weights = options?.weights ?? DEFAULT_MATCHING_WEIGHTS;
    const tolerance = this.resolveBudgetTolerance(options);
    const dealbreakers = this.evaluateDealbreakers(
      requester,
      candidate,
      options,
    );

    const rawScores = {
      budget: this.scoreBudget(requester, candidate, tolerance),
      cleanliness: this.scoreCleanliness(requester, candidate),
      sleepSchedule: this.scoreSleepSchedule(requester, candidate),
      noiseTolerance: this.scoreNoiseTolerance(requester, candidate),
      guestFrequency: this.scoreGuestFrequency(requester, candidate),
      socialLevel: this.scoreSocialLevel(requester, candidate),
      smoking: this.scoreSmoking(requester, candidate),
      pet: this.scorePet(requester, candidate),
      cooking: this.scoreCooking(requester, candidate),
    };

    const weightedSum =
      rawScores.budget * weights.budget +
      rawScores.cleanliness * weights.cleanliness +
      rawScores.sleepSchedule * weights.sleepSchedule +
      rawScores.noiseTolerance * weights.noiseTolerance +
      rawScores.guestFrequency * weights.guestFrequency +
      rawScores.socialLevel * weights.socialLevel +
      rawScores.smoking * weights.smoking +
      rawScores.pet * weights.pet +
      rawScores.cooking * weights.cooking;

    const exactScore = Number((clamp01(weightedSum) * 100).toFixed(4));
    const score = Math.round(exactScore);

    const breakdown: MatchBreakdown = {
      budget: Math.round(rawScores.budget * 100),
      cleanliness: Math.round(rawScores.cleanliness * 100),
      sleepSchedule: Math.round(rawScores.sleepSchedule * 100),
      noiseTolerance: Math.round(rawScores.noiseTolerance * 100),
      guestFrequency: Math.round(rawScores.guestFrequency * 100),
      socialLevel: Math.round(rawScores.socialLevel * 100),
      smoking: Math.round(rawScores.smoking * 100),
      pet: Math.round(rawScores.pet * 100),
      cooking: Math.round(rawScores.cooking * 100),
    };

    const matchedHighlights = this.extractHighlights(
      requester,
      candidate,
      rawScores,
      weights,
    );

    return {
      isCompatible: dealbreakers.passed,
      failedDealbreakers: dealbreakers.failedDealbreakers,
      score,
      exactScore,
      breakdown,
      matchedHighlights,
    };
  }

  private resolveBudgetTolerance(options?: MatchingOptions): number {
    if (options?.strictBudget) {
      return 0;
    }
    return options?.budgetTolerance ?? DEFAULT_BUDGET_TOLERANCE_VND;
  }

  private scoreBudget(
    a: MatchingProfileInput,
    b: MatchingProfileInput,
    tolerance: number,
  ): number {
    const overlapStart = Math.max(a.budgetMin, b.budgetMin);
    const overlapEnd = Math.min(a.budgetMax, b.budgetMax);

    if (overlapStart <= overlapEnd) {
      const overlap = overlapEnd - overlapStart;
      const widthA = a.budgetMax - a.budgetMin;
      const widthB = b.budgetMax - b.budgetMin;
      const minWidth = Math.min(widthA, widthB);

      if (minWidth === 0) {
        return 1;
      }

      const overlapCoeff = overlap / minWidth;
      return clamp01(0.5 + 0.5 * overlapCoeff);
    }

    const gap = overlapStart - overlapEnd;
    if (tolerance > 0 && gap <= tolerance) {
      return clamp01(0.3 * (1 - gap / tolerance));
    }

    return 0;
  }

  private scoreCleanliness(
    a: MatchingProfileInput,
    b: MatchingProfileInput,
  ): number {
    const diff = Math.abs(a.cleanlinessLevel - b.cleanlinessLevel);
    const base = 1 - diff / 4;

    // PHẠT THÊM KHI A CÓ MỨC SẠCH SẼ CAO HƠN B
    const asymmetricPenalty =
      a.cleanlinessLevel > b.cleanlinessLevel
        ? 0.05 * (a.cleanlinessLevel - b.cleanlinessLevel)
        : 0;

    return clamp01(base - asymmetricPenalty);
  }

  private scoreSleepSchedule(
    a: MatchingProfileInput,
    b: MatchingProfileInput,
  ): number {
    const diff = Math.abs(
      SLEEP_SCHEDULE_RANK[a.sleepSchedule] -
      SLEEP_SCHEDULE_RANK[b.sleepSchedule],
    );

    if (diff === 0) return 1;
    if (diff === 1) return 0.7;
    return 0.3;
  }

  private scoreNoiseTolerance(
    a: MatchingProfileInput,
    b: MatchingProfileInput,
  ): number {
    return clamp01(1 - Math.abs(a.noiseTolerance - b.noiseTolerance) / 4);
  }

  private scoreGuestFrequency(
    a: MatchingProfileInput,
    b: MatchingProfileInput,
  ): number {
    const similarity = clamp01(
      1 - Math.abs(a.guestFrequency - b.guestFrequency) / 4,
    );
    const crossCompatibility =
      b.guestFrequency <= a.noiseTolerance
        ? 1
        : clamp01(1 - (b.guestFrequency - a.noiseTolerance) / 4);

    return clamp01(0.6 * similarity + 0.4 * crossCompatibility);
  }

  private scoreSocialLevel(
    a: MatchingProfileInput,
    b: MatchingProfileInput,
  ): number {
    return clamp01(1 - Math.abs(a.socialLevel - b.socialLevel) / 4);
  }

  private scoreSmoking(
    a: MatchingProfileInput,
    b: MatchingProfileInput,
  ): number {
    if (a.smoking === b.smoking) {
      return 1;
    }

    if (!a.smoking && b.smoking) {
      return a.acceptsSmoking ? 0.7 : 0;
    }

    return b.acceptsSmoking ? 0.9 : 0;
  }

  private scorePet(a: MatchingProfileInput, b: MatchingProfileInput): number {
    if (a.petType === b.petType) {
      return 1;
    }

    if (a.petType === PetType.NONE && b.petType !== PetType.NONE) {
      return a.petFriendly ? 0.85 : 0;
    }

    if (a.petType !== PetType.NONE && b.petType === PetType.NONE) {
      return b.petFriendly ? 0.85 : 0;
    }

    return a.petFriendly && b.petFriendly ? 0.7 : 0;
  }

  private scoreCooking(
    a: MatchingProfileInput,
    b: MatchingProfileInput,
  ): number {
    return a.cooks === b.cooks ? 1 : 0.5;
  }

  private extractHighlights(
    a: MatchingProfileInput,
    b: MatchingProfileInput,
    rawScores: Record<keyof MatchingWeights, number>,
    weights: MatchingWeights,
  ): MatchHighlightCode[] {
    const candidates: Array<{ code: MatchHighlightCode; priority: number }> =
      [];

    const pushIf = (
      condition: boolean,
      code: MatchHighlightCode,
      key: keyof MatchingWeights,
    ) => {
      if (condition && rawScores[key] >= HIGHLIGHT_SCORE_THRESHOLD) {
        candidates.push({
          code,
          priority: rawScores[key] * weights[key],
        });
      }
    };

    pushIf(true, 'BUDGET_OVERLAP', 'budget');
    pushIf(true, 'SIMILAR_CLEANLINESS', 'cleanliness');
    pushIf(a.sleepSchedule === b.sleepSchedule, 'SAME_SLEEP_SCHEDULE', 'sleepSchedule');
    pushIf(true, 'COMPATIBLE_NOISE', 'noiseTolerance');
    pushIf(true, 'COMPATIBLE_GUESTS', 'guestFrequency');
    pushIf(true, 'SIMILAR_SOCIAL_LEVEL', 'socialLevel');
    pushIf(!a.smoking && !b.smoking, 'NON_SMOKING_MATCH', 'smoking');
    pushIf(
      a.petType !== PetType.NONE || b.petType !== PetType.NONE
        ? rawScores.pet >= 0.85
        : a.petFriendly && b.petFriendly,
      'PET_FRIENDLY_MATCH',
      'pet',
    );
    pushIf(a.cooks && b.cooks, 'BOTH_COOK', 'cooking');

    return candidates
      .sort((x, y) => y.priority - x.priority)
      .slice(0, MAX_MATCH_HIGHLIGHTS)
      .map((item) => item.code);
  }
}
