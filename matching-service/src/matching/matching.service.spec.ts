import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Gender,
  GenderPreference,
  PetType,
  SleepSchedule,
} from '../generated/prisma/enums.js';
import { MatchingEngine } from './matching.engine.js';
import { MatchingService } from './matching.service.js';

describe('MatchingService', () => {
  let service: MatchingService;
  let engine: MatchingEngine;
  let prisma: {
    roommateProfile: {
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
    };
    matchingScore: {
      deleteMany: ReturnType<typeof vi.fn>;
      createMany: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
  };

  const profileA = {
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
    bio: 'Gọn gàng',
    isFinding: true,
    createdAt: new Date('2026-08-01T00:00:00.000Z'),
    updatedAt: new Date('2026-08-01T00:00:00.000Z'),
  };

  const profileB = {
    ...profileA,
    id: 'profile-b',
    userId: 'user-b',
    cleanlinessLevel: 3,
    updatedAt: new Date('2026-08-02T00:00:00.000Z'),
  };

  beforeEach(() => {
    prisma = {
      roommateProfile: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
      },
      matchingScore: {
        deleteMany: vi.fn(),
        createMany: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
      },
    };
    engine = new MatchingEngine();
    service = new MatchingService(prisma as any, engine);
  });

  describe('recomputeForUser', () => {
    it('clears old scores and stops when profile is not finding', async () => {
      prisma.roommateProfile.findUnique.mockResolvedValue({
        ...profileA,
        isFinding: false,
      });

      await service.recomputeForUser('user-a');

      expect(prisma.matchingScore.deleteMany).toHaveBeenCalledWith({
        where: { OR: [{ userId: 'user-a' }, { targetUserId: 'user-a' }] },
      });
      expect(prisma.roommateProfile.findMany).not.toHaveBeenCalled();
      expect(prisma.matchingScore.createMany).not.toHaveBeenCalled();
    });

    it('filters by exact province and ward, stores both directions (A->B and B->A), and trims overflow', async () => {
      prisma.roommateProfile.findUnique.mockResolvedValue(profileA);
      prisma.roommateProfile.findMany.mockResolvedValue([profileB]);
      prisma.matchingScore.findMany.mockResolvedValue([{ id: 'overflow-51' }]);

      await service.recomputeForUser('user-a');

      expect(prisma.roommateProfile.findMany).toHaveBeenCalledWith({
        where: expect.objectContaining({
          isFinding: true,
          userId: { not: 'user-a' },
          provinceName: { equals: 'TP. Hồ Chí Minh', mode: 'insensitive' },
          wardName: { equals: 'Phường Bến Nghé', mode: 'insensitive' },
          smoking: false,
        }),
      });

      expect(prisma.matchingScore.createMany).toHaveBeenCalledTimes(1);
      const inserted =
        prisma.matchingScore.createMany.mock.calls[0][0].data;
      expect(inserted).toHaveLength(2);
      expect(inserted[0]).toMatchObject({
        userId: 'user-a',
        targetUserId: 'user-b',
        targetProfileId: 'profile-b',
      });
      expect(inserted[1]).toMatchObject({
        userId: 'user-b',
        targetUserId: 'user-a',
        targetProfileId: 'profile-a',
      });
      expect(inserted[0].matchedHighlights.length).toBeLessThanOrEqual(3);
      expect(inserted[0]).not.toHaveProperty('breakdown');

      expect(prisma.matchingScore.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ['overflow-51'] } },
      });
    });

    it('caps forward stored matches at Top 50', async () => {
      prisma.roommateProfile.findUnique.mockResolvedValue(profileA);
      const candidates = Array.from({ length: 60 }, (_, idx) => ({
        ...profileB,
        id: `profile-${idx}`,
        userId: `user-${idx}`,
      }));
      prisma.roommateProfile.findMany.mockResolvedValue(candidates);
      prisma.matchingScore.findMany.mockResolvedValue([]);

      await service.recomputeForUser('user-a');

      const inserted =
        prisma.matchingScore.createMany.mock.calls[0][0].data;
      const forwardRows = inserted.filter(
        (r: { userId: string }) => r.userId === 'user-a',
      );
      const reverseRows = inserted.filter(
        (r: { targetUserId: string }) => r.targetUserId === 'user-a',
      );

      expect(forwardRows).toHaveLength(50);
      expect(reverseRows).toHaveLength(60);
    });
  });

  describe('getRecommendations', () => {
    it('throws NotFoundException when requester has no profile', async () => {
      prisma.roommateProfile.findUnique.mockResolvedValue(null);

      await expect(
        service.getRecommendations('user-a', {
          page: 1,
          limit: 10,
          minScore: 0,
          strictBudget: false,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('reads precomputed scores from MatchingScore with minScore and strictBudget filters', async () => {
      prisma.roommateProfile.findUnique.mockResolvedValue(profileA);
      prisma.matchingScore.findMany.mockResolvedValue([
        {
          id: 'score-1',
          userId: 'user-a',
          targetUserId: 'user-b',
          targetProfileId: 'profile-b',
          score: 96,
          exactScore: 95.5,
          matchedHighlights: ['BUDGET_OVERLAP', 'SIMILAR_CLEANLINESS'],
          updatedAt: new Date('2026-08-03T00:00:00.000Z'),
          targetProfile: profileB,
        },
      ]);
      prisma.matchingScore.count.mockResolvedValue(1);

      const result = await service.getRecommendations('user-a', {
        page: 1,
        limit: 10,
        minScore: 70,
        strictBudget: true,
      });

      expect(prisma.matchingScore.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId: 'user-a',
            score: { gte: 70 },
            targetProfile: {
              isFinding: true,
              budgetMax: { gte: 2_000_000 },
              budgetMin: { lte: 4_000_000 },
            },
          },
          orderBy: [
            { score: 'desc' },
            { exactScore: 'desc' },
            { updatedAt: 'desc' },
          ],
        }),
      );
      expect(result.data).toHaveLength(1);
      expect(result.data[0].score).toBe(96);
      expect(result.data[0].profile.id).toBe('profile-b');
      expect(result.meta).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
    });
  });

  describe('getCompatibilityWithProfile', () => {
    it('throws BadRequestException when comparing with own profile', async () => {
      prisma.roommateProfile.findUnique
        .mockResolvedValueOnce(profileA)
        .mockResolvedValueOnce(profileA);

      await expect(
        service.getCompatibilityWithProfile('user-a', 'profile-a'),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws NotFoundException when target profile is hidden', async () => {
      prisma.roommateProfile.findUnique
        .mockResolvedValueOnce(profileA)
        .mockResolvedValueOnce({ ...profileB, isFinding: false });

      await expect(
        service.getCompatibilityWithProfile('user-a', 'profile-b'),
      ).rejects.toThrow(NotFoundException);
    });

    it('returns detailed compatibility including breakdown and dealbreakers', async () => {
      prisma.roommateProfile.findUnique
        .mockResolvedValueOnce(profileA)
        .mockResolvedValueOnce({
          ...profileB,
          smoking: true,
          acceptsSmoking: true,
        });

      const result = await service.getCompatibilityWithProfile(
        'user-a',
        'profile-b',
      );

      expect(result.targetProfileId).toBe('profile-b');
      expect(result.isCompatible).toBe(false);
      expect(result.failedDealbreakers).toContain('SMOKING_INCOMPATIBLE');
      expect(result.breakdown).toBeDefined();
    });
  });
});
