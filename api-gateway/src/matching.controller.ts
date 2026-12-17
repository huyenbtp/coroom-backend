import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import type { Request } from 'express';

import { HttpClientService } from './common/http/http-client.service.js';
import { JwtGuard } from './common/jwt/jwt.guard.js';
import { RolesGuard } from './common/roles/roles.guard.js';
import { Roles } from './common/roles/roles.decorator.js';

@Controller('matching')
export class MatchingController {
  constructor(
    private readonly httpClient: HttpClientService,
  ) {}

  // Tạo hồ sơ tìm bạn cùng phòng - chỉ SEEKER
  @Post('roommate-profiles')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('SEEKER')
  createProfile(
    @Req() req: Request & { user: any },
    @Body() body: any,
  ) {
    return this.httpClient.post(
      `${process.env.MATCHING_SERVICE_URL}/roommate-profiles`,
      body,
      {
        'x-user-id': req.user.sub,
      },
    );
  }

  // Tìm kiếm danh sách hồ sơ tìm bạn cùng phòng - công khai
  @Get('roommate-profiles')
  findAllProfiles(@Query() query: Record<string, any>) {
    return this.httpClient.get(
      `${process.env.MATCHING_SERVICE_URL}/roommate-profiles`,
      { params: query },
    );
  }

  // Lấy hồ sơ của chính mình - chỉ SEEKER
  @Get('roommate-profiles/me')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('SEEKER')
  findMyProfile(@Req() req: Request & { user: any }) {
    return this.httpClient.get(
      `${process.env.MATCHING_SERVICE_URL}/roommate-profiles/me`,
      {
        headers: {
          'x-user-id': req.user.sub,
        },
      },
    );
  }

  // Xem chi tiết hồ sơ theo id - công khai
  @Get('roommate-profiles/:id')
  findOneProfile(@Param('id') id: string) {
    return this.httpClient.get(
      `${process.env.MATCHING_SERVICE_URL}/roommate-profiles/${id}`,
    );
  }

  // Cập nhật hồ sơ của chính mình - chỉ SEEKER
  @Patch('roommate-profiles/me')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('SEEKER')
  updateMyProfile(
    @Req() req: Request & { user: any },
    @Body() body: any,
  ) {
    return this.httpClient.patch(
      `${process.env.MATCHING_SERVICE_URL}/roommate-profiles/me`,
      body,
      {
        'x-user-id': req.user.sub,
      },
    );
  }

  // Cập nhật hồ sơ theo id - chỉ SEEKER (service kiểm tra chủ sở hữu)
  @Patch('roommate-profiles/:id')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('SEEKER')
  updateProfile(
    @Param('id') id: string,
    @Req() req: Request & { user: any },
    @Body() body: any,
  ) {
    return this.httpClient.patch(
      `${process.env.MATCHING_SERVICE_URL}/roommate-profiles/${id}`,
      body,
      {
        'x-user-id': req.user.sub,
      },
    );
  }

  // Xóa hồ sơ của chính mình - chỉ SEEKER
  @Delete('roommate-profiles/me')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('SEEKER')
  removeMyProfile(@Req() req: Request & { user: any }) {
    return this.httpClient.delete(
      `${process.env.MATCHING_SERVICE_URL}/roommate-profiles/me`,
      {
        'x-user-id': req.user.sub,
      },
    );
  }

  // Gợi ý bạn cùng phòng phù hợp (Top 50 đã tính sẵn) - chỉ SEEKER
  @Get('recommendations')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('SEEKER')
  getRecommendations(
    @Req() req: Request & { user: any },
    @Query() query: Record<string, any>,
  ) {
    return this.httpClient.get(
      `${process.env.MATCHING_SERVICE_URL}/matches/recommendations`,
      {
        headers: {
          'x-user-id': req.user.sub,
        },
        params: query,
      },
    );
  }

  // Kiểm tra chi tiết độ tương hợp 1-1 với một hồ sơ - chỉ SEEKER
  @Get('compatibility/:profileId')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('SEEKER')
  getCompatibility(
    @Param('profileId') profileId: string,
    @Req() req: Request & { user: any },
  ) {
    return this.httpClient.get(
      `${process.env.MATCHING_SERVICE_URL}/matches/compatibility/${profileId}`,
      {
        headers: {
          'x-user-id': req.user.sub,
        },
      },
    );
  }

  // Xóa hồ sơ theo id - chỉ SEEKER (service kiểm tra chủ sở hữu)
  @Delete('roommate-profiles/:id')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('SEEKER')
  removeProfile(
    @Param('id') id: string,
    @Req() req: Request & { user: any },
  ) {
    return this.httpClient.delete(
      `${process.env.MATCHING_SERVICE_URL}/roommate-profiles/${id}`,
      {
        'x-user-id': req.user.sub,
      },
    );
  }
}
