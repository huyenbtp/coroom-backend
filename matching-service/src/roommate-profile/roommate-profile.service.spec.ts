import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RoommateProfileService } from './roommate-profile.service.js';
import {
  Gender,
  GenderPreference,
  PetType,
  SleepSchedule,
} from '../generated/prisma/enums.js';

describe('RoommateProfileService', () => {
  let service: RoommateProfileService;
  let matchingService: {
    recomputeForUser: ReturnType<typeof vi.fn>;
    clearScoresForUser: ReturnType<typeof vi.fn>;
  };
  let prisma: {
    roommateProfile: {
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
  };

  const mockProfile = {
    id: 'profile-1',
    userId: 'user-1',
    budgetMin: 2000000,
    budgetMax: 4000000,
    moveInDate: new Date('2026-09-01T00:00:00.000Z'),
    gender: Gender.MALE,
    genderPreference: GenderPreference.ANY,
    smoking: false,
    acceptsSmoking: false,
    petFriendly: true,
    petType: PetType.CAT,
    cleanlinessLevel: 4,
    cooks: true,
    guestFrequency: 2,
    socialLevel: 3,
    noiseTolerance: 2,
    sleepSchedule: SleepSchedule.NORMAL,
    provinceName: 'TP. Hồ Chí Minh',
    wardName: 'Phường Bến Nghé',
    bio: 'Gọn gàng, yên tĩnh',
    isFinding: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    prisma = {
      roommateProfile: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
    };

    matchingService = {
      recomputeForUser: vi.fn().mockResolvedValue(undefined),
      clearScoresForUser: vi.fn().mockResolvedValue(undefined),
    };

    service = new RoommateProfileService(prisma as any, matchingService as any);
  });

  describe('create', () => {
    it('creates a profile when valid and user has no existing profile', async () => {
      prisma.roommateProfile.findUnique.mockResolvedValue(null);
      prisma.roommateProfile.create.mockResolvedValue(mockProfile);

      const result = await service.create('user-1', {
        budgetMin: 2000000,
        budgetMax: 4000000,
        moveInDate: '2026-09-01T00:00:00.000Z',
        gender: Gender.MALE,
        acceptsSmoking: false,
        cooks: true,
        guestFrequency: 2,
        socialLevel: 3,
        noiseTolerance: 2,
        provinceName: 'TP. Hồ Chí Minh',
        wardName: 'Phường Bến Nghé',
      });

      expect(result).toEqual(mockProfile);
      expect(matchingService.recomputeForUser).toHaveBeenCalledWith('user-1');
      expect(prisma.roommateProfile.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'user-1',
          budgetMin: 2000000,
          budgetMax: 4000000,
          moveInDate: new Date('2026-09-01T00:00:00.000Z'),
          acceptsSmoking: false,
          cooks: true,
          guestFrequency: 2,
          socialLevel: 3,
          noiseTolerance: 2,
        }),
      });
    });

    it('throws BadRequestException when budgetMin > budgetMax', async () => {
      await expect(
        service.create('user-1', {
          budgetMin: 5000000,
          budgetMax: 3000000,
          gender: Gender.MALE,
          provinceName: 'TP. Hồ Chí Minh',
          wardName: 'Phường Bến Nghé',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws ConflictException when user already has a profile', async () => {
      prisma.roommateProfile.findUnique.mockResolvedValue(mockProfile);

      await expect(
        service.create('user-1', {
          budgetMin: 2000000,
          budgetMax: 4000000,
          gender: Gender.MALE,
          provinceName: 'TP. Hồ Chí Minh',
          wardName: 'Phường Bến Nghé',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('findAll', () => {
    it('returns paginated profiles with filters', async () => {
      prisma.roommateProfile.findMany.mockResolvedValue([mockProfile]);
      prisma.roommateProfile.count.mockResolvedValue(1);

      const result = await service.findAll({
        provinceName: 'Hồ Chí Minh',
        budgetMin: 2500000,
        budgetMax: 3500000,
        acceptsSmoking: false,
        cooks: true,
        guestFrequency: 2,
        socialLevel: 3,
        noiseTolerance: 2,
        page: 1,
        limit: 10,
      });

      expect(prisma.roommateProfile.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            acceptsSmoking: false,
            cooks: true,
            guestFrequency: 2,
            socialLevel: 3,
            noiseTolerance: 2,
          }),
        }),
      );
      expect(result).toEqual({
        data: [mockProfile],
        meta: {
          page: 1,
          limit: 10,
          total: 1,
          totalPages: 1,
        },
      });
    });

    it('throws BadRequestException when query budgetMin > budgetMax', async () => {
      await expect(
        service.findAll({
          budgetMin: 5000000,
          budgetMax: 2000000,
          page: 1,
          limit: 10,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('findOne', () => {
    it('returns hidden profile to its owner', async () => {
      prisma.roommateProfile.findUnique.mockResolvedValue({
        ...mockProfile,
        isFinding: false,
      });

      const result = await service.findOne('profile-1', 'user-1');
      expect(result.id).toBe('profile-1');
    });

    it('throws NotFoundException for hidden profile requested by another user', async () => {
      prisma.roommateProfile.findUnique.mockResolvedValue({
        ...mockProfile,
        isFinding: false,
      });

      await expect(service.findOne('profile-1', 'user-2')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('updates profile for owner', async () => {
      prisma.roommateProfile.findUnique.mockResolvedValue(mockProfile);
      prisma.roommateProfile.update.mockResolvedValue({
        ...mockProfile,
        bio: 'Updated bio',
        acceptsSmoking: true,
        cooks: false,
        guestFrequency: 1,
        socialLevel: 5,
        noiseTolerance: 4,
      });

      const result = await service.update('profile-1', 'user-1', {
        bio: 'Updated bio',
        acceptsSmoking: true,
        cooks: false,
        guestFrequency: 1,
        socialLevel: 5,
        noiseTolerance: 4,
      });

      expect(prisma.roommateProfile.update).toHaveBeenCalledWith({
        where: { id: 'profile-1' },
        data: expect.objectContaining({
          bio: 'Updated bio',
          acceptsSmoking: true,
          cooks: false,
          guestFrequency: 1,
          socialLevel: 5,
          noiseTolerance: 4,
        }),
      });
      expect(result.bio).toBe('Updated bio');
      expect(result.acceptsSmoking).toBe(true);
      expect(result.cooks).toBe(false);
      expect(result.guestFrequency).toBe(1);
      expect(result.socialLevel).toBe(5);
      expect(result.noiseTolerance).toBe(4);
      expect(matchingService.recomputeForUser).toHaveBeenCalledWith('user-1');
    });

    it('throws ForbiddenException when non-owner tries to update', async () => {
      prisma.roommateProfile.findUnique.mockResolvedValue(mockProfile);

      await expect(
        service.update('profile-1', 'user-2', { bio: 'Hack' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws BadRequestException when merged budgetMin > budgetMax', async () => {
      prisma.roommateProfile.findUnique.mockResolvedValue(mockProfile);

      await expect(
        service.update('profile-1', 'user-1', { budgetMin: 5000000 }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('remove', () => {
    it('deletes profile for owner', async () => {
      prisma.roommateProfile.findUnique.mockResolvedValue(mockProfile);
      prisma.roommateProfile.delete.mockResolvedValue(mockProfile);

      const result = await service.remove('profile-1', 'user-1');
      expect(matchingService.clearScoresForUser).toHaveBeenCalledWith('user-1');
      expect(result).toEqual({
        message: 'Roommate profile deleted successfully',
      });
    });

    it('throws ForbiddenException when non-owner tries to delete', async () => {
      prisma.roommateProfile.findUnique.mockResolvedValue(mockProfile);

      await expect(service.remove('profile-1', 'user-2')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});
