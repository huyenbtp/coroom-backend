import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';

import { RoommateProfileService } from './roommate-profile.service.js';
import { CreateRoommateProfileDto } from './dto/create-roommate-profile.dto.js';
import { UpdateRoommateProfileDto } from './dto/update-roommate-profile.dto.js';
import { QueryRoommateProfileDto } from './dto/query-roommate-profile.dto.js';

@Controller('roommate-profiles')
export class RoommateProfileController {
  constructor(
    private readonly roommateProfileService: RoommateProfileService,
  ) {}

  private requireUserId(userId?: string): string {
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    return userId;
  }

  @Post()
  create(
    @Headers('x-user-id') userId: string,
    @Body() dto: CreateRoommateProfileDto,
  ) {
    return this.roommateProfileService.create(
      this.requireUserId(userId),
      dto,
    );
  }

  @Get()
  findAll(@Query() query: QueryRoommateProfileDto) {
    return this.roommateProfileService.findAll(query);
  }

  @Get('me')
  findMine(@Headers('x-user-id') userId: string) {
    return this.roommateProfileService.findMine(this.requireUserId(userId));
  }

  @Get(':id')
  findOne(
    @Param('id') id: string,
    @Headers('x-user-id') userId?: string,
  ) {
    return this.roommateProfileService.findOne(id, userId);
  }

  @Patch('me')
  updateMine(
    @Headers('x-user-id') userId: string,
    @Body() dto: UpdateRoommateProfileDto,
  ) {
    return this.roommateProfileService.updateMine(
      this.requireUserId(userId),
      dto,
    );
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Headers('x-user-id') userId: string,
    @Body() dto: UpdateRoommateProfileDto,
  ) {
    return this.roommateProfileService.update(
      id,
      this.requireUserId(userId),
      dto,
    );
  }

  @Delete('me')
  removeMine(@Headers('x-user-id') userId: string) {
    return this.roommateProfileService.removeMine(this.requireUserId(userId));
  }

  @Delete(':id')
  remove(
    @Param('id') id: string,
    @Headers('x-user-id') userId: string,
  ) {
    return this.roommateProfileService.remove(
      id,
      this.requireUserId(userId),
    );
  }
}
