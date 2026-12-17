import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { MatchingService } from '../matching/matching.service.js';
import { CreateRoommateProfileDto } from './dto/create-roommate-profile.dto.js';
import { UpdateRoommateProfileDto } from './dto/update-roommate-profile.dto.js';
import { QueryRoommateProfileDto } from './dto/query-roommate-profile.dto.js';

import { type Prisma } from '../generated/prisma/client.js';

@Injectable()
export class RoommateProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly matchingService: MatchingService,
  ) {}

  async create(userId: string, dto: CreateRoommateProfileDto) {
    this.validateBudgetRange(dto.budgetMin, dto.budgetMax);

    const existing = await this.prisma.roommateProfile.findUnique({
      where: { userId },
    });

    if (existing) {
      throw new ConflictException(
        'Roommate profile already exists for this user',
      );
    }

    const { moveInDate, ...profileData } = dto;

    const created = await this.prisma.roommateProfile.create({
      data: {
        ...profileData,
        userId,
        ...(moveInDate !== undefined && { moveInDate: new Date(moveInDate) }),
      },
    });

    await this.matchingService.recomputeForUser(userId);

    return created;
  }

  async findAll(query: QueryRoommateProfileDto) {
    const {
      provinceName,
      wardName,
      budgetMin,
      budgetMax,
      gender,
      genderPreference,
      smoking,
      acceptsSmoking,
      petFriendly,
      petType,
      cleanlinessLevel,
      cooks,
      guestFrequency,
      socialLevel,
      noiseTolerance,
      sleepSchedule,
      isFinding = true,
      page = 1,
      limit = 10,
    } = query;

    if (budgetMin !== undefined && budgetMax !== undefined) {
      this.validateBudgetRange(budgetMin, budgetMax);
    }

    const where: Prisma.RoommateProfileWhereInput = {
      isFinding,
      ...(provinceName && {
        provinceName: {
          contains: provinceName,
          mode: 'insensitive' as const,
        },
      }),
      ...(wardName && {
        wardName: {
          contains: wardName,
          mode: 'insensitive' as const,
        },
      }),
      ...(budgetMin !== undefined && {
        budgetMax: { gte: budgetMin },
      }),
      ...(budgetMax !== undefined && {
        budgetMin: { lte: budgetMax },
      }),
      ...(gender && { gender }),
      ...(genderPreference && { genderPreference }),
      ...(smoking !== undefined && { smoking }),
      ...(acceptsSmoking !== undefined && { acceptsSmoking }),
      ...(petFriendly !== undefined && { petFriendly }),
      ...(petType && { petType }),
      ...(cleanlinessLevel !== undefined && { cleanlinessLevel }),
      ...(cooks !== undefined && { cooks }),
      ...(guestFrequency !== undefined && { guestFrequency }),
      ...(socialLevel !== undefined && { socialLevel }),
      ...(noiseTolerance !== undefined && { noiseTolerance }),
      ...(sleepSchedule && { sleepSchedule }),
    };

    const take = Math.min(limit, 20);

    const [data, total] = await Promise.all([
      this.prisma.roommateProfile.findMany({
        where,
        skip: (page - 1) * take,
        take,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.roommateProfile.count({ where }),
    ]);

    return {
      data,
      meta: {
        page,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    };
  }

  async findMine(userId: string) {
    const profile = await this.prisma.roommateProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new NotFoundException('Roommate profile not found');
    }

    return profile;
  }

  async findOne(id: string, requesterId?: string) {
    const profile = await this.prisma.roommateProfile.findUnique({
      where: { id },
    });

    if (!profile) {
      throw new NotFoundException('Roommate profile not found');
    }

    if (!profile.isFinding && profile.userId !== requesterId) {
      throw new NotFoundException('Roommate profile not found');
    }

    return profile;
  }

  async updateMine(userId: string, dto: UpdateRoommateProfileDto) {
    const existing = await this.findMine(userId);
    return this.performUpdate(existing.id, existing, dto);
  }

  async update(id: string, userId: string, dto: UpdateRoommateProfileDto) {
    const existing = await this.ensureOwner(id, userId);
    return this.performUpdate(id, existing, dto);
  }

  async removeMine(userId: string) {
    const existing = await this.findMine(userId);

    await this.prisma.roommateProfile.delete({
      where: { id: existing.id },
    });

    await this.matchingService.clearScoresForUser(userId);

    return { message: 'Roommate profile deleted successfully' };
  }

  async remove(id: string, userId: string) {
    await this.ensureOwner(id, userId);

    await this.prisma.roommateProfile.delete({
      where: { id },
    });

    await this.matchingService.clearScoresForUser(userId);

    return { message: 'Roommate profile deleted successfully' };
  }

  private async performUpdate(
    id: string,
    existing: { budgetMin: number; budgetMax: number },
    dto: UpdateRoommateProfileDto,
  ) {
    const nextBudgetMin = dto.budgetMin ?? existing.budgetMin;
    const nextBudgetMax = dto.budgetMax ?? existing.budgetMax;
    this.validateBudgetRange(nextBudgetMin, nextBudgetMax);

    const { moveInDate, ...profileData } = dto;

    const updated = await this.prisma.roommateProfile.update({
      where: { id },
      data: {
        ...profileData,
        ...(moveInDate !== undefined && { moveInDate: new Date(moveInDate) }),
      },
    });

    await this.matchingService.recomputeForUser(updated.userId);

    return updated;
  }

  private async ensureOwner(id: string, userId: string) {
    const profile = await this.prisma.roommateProfile.findUnique({
      where: { id },
    });

    if (!profile) {
      throw new NotFoundException('Roommate profile not found');
    }

    if (profile.userId !== userId) {
      throw new ForbiddenException(
        'You do not own this roommate profile',
      );
    }

    return profile;
  }

  private validateBudgetRange(budgetMin: number, budgetMax: number) {
    if (budgetMin > budgetMax) {
      throw new BadRequestException('budgetMin must not exceed budgetMax');
    }
  }
}
