import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  Gender,
  GenderPreference,
  PetType,
  type Prisma,
  type RoommateProfile,
} from '../generated/prisma/client.js';
import {
  DEFAULT_BUDGET_TOLERANCE_VND,
  TOP_MATCHES_LIMIT,
} from './matching.constants.js';
import { MatchingEngine } from './matching.engine.js';
import { QueryMatchRecommendationsDto } from './dto/query-match-recommendations.dto.js';
import type {
  MatchCompatibilityResult,
  MatchHighlightCode,
  PaginatedMatchRecommendations,
} from './matching.types.js';

@Injectable()
export class MatchingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly matchingEngine: MatchingEngine,
  ) { }

  // XÓA TOÀN BỘ MATCHING SCORE ĐÃ TÍNH CHO 1 USER
  async clearScoresForUser(userId: string): Promise<void> {
    await this.prisma.matchingScore.deleteMany({
      where: {
        OR: [{ userId }, { targetUserId: userId }],
      },
    });
  }

  // TÍNH ĐIỂM CHO 1 USER
  async recomputeForUser(userId: string): Promise<void> {
    await this.clearScoresForUser(userId);

    const requester = await this.prisma.roommateProfile.findUnique({
      where: { userId },
    });

    if (!requester || !requester.isFinding) {
      return;
    }

    // STAGE 1: Hard-Constraint Pre-filtering (tại PostgreSQL/Prisma)
    const candidates = await this.prisma.roommateProfile.findMany({
      where: this.buildCandidateWhere(requester, DEFAULT_BUDGET_TOLERANCE_VND),
    });

    if (candidates.length === 0) {
      return;
    }

    const forwardScored: Array<{
      candidate: RoommateProfile;
      score: number;
      exactScore: number;
      matchedHighlights: MatchHighlightCode[];
    }> = [];

    const reverseRows: Prisma.MatchingScoreCreateManyInput[] = [];
    const affectedCandidateUserIds: string[] = [];

    // STAGE 2: Tính điểm tương hợp với từng candidate đã lọc
    for (const candidate of candidates) {
      const forward = this.matchingEngine.calculateCompatibility(
        requester,
        candidate,
      );

      if (!forward.isCompatible) {
        continue;
      }

      forwardScored.push({
        candidate,
        score: forward.score,
        exactScore: forward.exactScore,
        matchedHighlights: forward.matchedHighlights,
      });

      // CHIỀU NGƯỢC LẠI
      const reverse = this.matchingEngine.calculateCompatibility(
        candidate,
        requester,
      );

      if (reverse.isCompatible) {
        reverseRows.push({
          userId: candidate.userId,
          targetUserId: requester.userId,
          targetProfileId: requester.id,
          score: reverse.score,
          exactScore: reverse.exactScore,
          matchedHighlights: reverse.matchedHighlights,
        });
        affectedCandidateUserIds.push(candidate.userId);
      }
    }

    // SẮP XẾP
    forwardScored.sort((a, b) => {
      if (b.exactScore !== a.exactScore) {
        return b.exactScore - a.exactScore;
      }
      const updatedDiff =
        b.candidate.updatedAt.getTime() - a.candidate.updatedAt.getTime();
      if (updatedDiff !== 0) {
        return updatedDiff;
      }
      return a.candidate.id.localeCompare(b.candidate.id);
    });

    // LẤY TOP ĐIỂM CAO
    const topForwardRows: Prisma.MatchingScoreCreateManyInput[] = forwardScored
      .slice(0, TOP_MATCHES_LIMIT)
      .map((item) => ({
        userId: requester.userId,
        targetUserId: item.candidate.userId,
        targetProfileId: item.candidate.id,
        score: item.score,
        exactScore: item.exactScore,
        matchedHighlights: item.matchedHighlights,
      }));

    // LƯU VÀO DB
    const rowsToInsert = [...topForwardRows, ...reverseRows];
    if (rowsToInsert.length > 0) {
      await this.prisma.matchingScore.createMany({
        data: rowsToInsert,
        skipDuplicates: true,
      });
    }

    if (affectedCandidateUserIds.length > 0) {
      await this.trimTopMatchesForUsers(affectedCandidateUserIds);
    }
  }

  async getRecommendations(
    userId: string,
    query: QueryMatchRecommendationsDto,
  ): Promise<PaginatedMatchRecommendations> {
    const requester = await this.prisma.roommateProfile.findUnique({
      where: { userId },
    });

    if (!requester) {
      throw new NotFoundException('Roommate profile not found');
    }

    const { page, limit, minScore, strictBudget } = query;
    const take = Math.min(limit, 20);

    const where: Prisma.MatchingScoreWhereInput = {
      userId,
      ...(minScore > 0 && { score: { gte: minScore } }),
      targetProfile: {
        isFinding: true,
        ...(strictBudget && {
          budgetMax: { gte: requester.budgetMin },
          budgetMin: { lte: requester.budgetMax },
        }),
      },
    };

    const [rows, total] = await Promise.all([
      this.prisma.matchingScore.findMany({
        where,
        include: { targetProfile: true },
        orderBy: [
          { score: 'desc' },
          { exactScore: 'desc' },
          { updatedAt: 'desc' },
        ],
        skip: (page - 1) * take,
        take,
      }),
      this.prisma.matchingScore.count({ where }),
    ]);

    return {
      data: rows.map((row) => ({
        profile: row.targetProfile,
        score: row.score,
        matchedHighlights: row.matchedHighlights as MatchHighlightCode[],
        updatedAt: row.updatedAt,
      })),
      meta: {
        page,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    };
  }

  async getCompatibilityWithProfile(
    userId: string,
    targetProfileId: string,
  ): Promise<
    MatchCompatibilityResult & {
      targetProfileId: string;
      targetUserId: string;
    }
  > {
    const [requester, target] = await Promise.all([
      this.prisma.roommateProfile.findUnique({ where: { userId } }),
      this.prisma.roommateProfile.findUnique({ where: { id: targetProfileId } }),
    ]);

    if (!requester) {
      throw new NotFoundException('Roommate profile not found');
    }

    if (!target || !target.isFinding) {
      throw new NotFoundException('Target roommate profile not found');
    }

    if (target.userId === userId) {
      throw new BadRequestException(
        'Cannot calculate compatibility with your own profile',
      );
    }

    const result = this.matchingEngine.calculateCompatibility(
      requester,
      target,
    );

    return {
      targetProfileId: target.id,
      targetUserId: target.userId,
      ...result,
    };
  }

  private buildCandidateWhere(
    requester: RoommateProfile,
    budgetTolerance: number,
  ): Prisma.RoommateProfileWhereInput {
    const allowedCandidateGenderPrefs: GenderPreference[] =
      requester.gender === Gender.OTHER
        ? [GenderPreference.ANY]
        : [
          GenderPreference.ANY,
          requester.gender as unknown as GenderPreference,
        ];

    return {
      isFinding: true,
      userId: { not: requester.userId },
      provinceName: {
        equals: requester.provinceName,
        mode: 'insensitive',
      },
      wardName: {
        equals: requester.wardName,
        mode: 'insensitive',
      },
      ...(requester.genderPreference !== GenderPreference.ANY && {
        gender: requester.genderPreference as unknown as Gender,
      }),
      genderPreference: {
        in: allowedCandidateGenderPrefs,
      },
      ...(requester.smoking && { acceptsSmoking: true }),
      ...(!requester.acceptsSmoking && { smoking: false }),
      ...(requester.petType !== PetType.NONE && { petFriendly: true }),
      ...(!requester.petFriendly && { petType: PetType.NONE }),
      budgetMax: {
        gte: Math.max(0, requester.budgetMin - budgetTolerance),
      },
      budgetMin: {
        lte: requester.budgetMax + budgetTolerance,
      },
    };
  }

  // LẤY TOP KẾT QUẢ CHO MỖI USER TRONG DANH SÁCH (MẶC ĐỊNH LÀ 50 KẾT QUẢ) 
  private async trimTopMatchesForUsers(userIds: string[]): Promise<void> {
    const overflowLists = await Promise.all(
      userIds.map((candidateUserId) =>
        this.prisma.matchingScore.findMany({
          where: { userId: candidateUserId },
          orderBy: [
            { score: 'desc' },
            { exactScore: 'desc' },
            { updatedAt: 'desc' },
          ],
          skip: TOP_MATCHES_LIMIT,
          select: { id: true },
        }),
      ),
    );

    const overflowIds = overflowLists.flat().map((row) => row.id);
    if (overflowIds.length > 0) {
      await this.prisma.matchingScore.deleteMany({
        where: { id: { in: overflowIds } },
      });
    }
  }
}
