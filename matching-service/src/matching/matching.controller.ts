import {
  Controller,
  Get,
  Headers,
  Param,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { MatchingService } from './matching.service.js';
import { QueryMatchRecommendationsDto } from './dto/query-match-recommendations.dto.js';

@Controller('matches')
export class MatchingController {
  constructor(private readonly matchingService: MatchingService) {}

  private requireUserId(userId?: string): string {
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    return userId;
  }

  @Get('recommendations')
  getRecommendations(
    @Headers('x-user-id') userId: string,
    @Query() query: QueryMatchRecommendationsDto,
  ) {
    return this.matchingService.getRecommendations(
      this.requireUserId(userId),
      query,
    );
  }

  @Get('compatibility/:profileId')
  getCompatibility(
    @Headers('x-user-id') userId: string,
    @Param('profileId') profileId: string,
  ) {
    return this.matchingService.getCompatibilityWithProfile(
      this.requireUserId(userId),
      profileId,
    );
  }
}
