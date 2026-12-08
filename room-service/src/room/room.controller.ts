import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Headers,
  UnauthorizedException,
} from '@nestjs/common';

import { RoomService } from './room.service.js';
import { CreateRoomDto } from './dto/create-room.dto.js';
import { UpdateRoomDto } from './dto/update-room.dto.js';
import { UpdateRoomStatusDto } from './dto/update-room-status.dto.js';
import { ModerateRoomDto } from './dto/moderate-room.dto.js';
import { QueryRoomDto } from './dto/query-room.dto.js';

@Controller('rooms')
export class RoomController {
  constructor(private readonly roomService: RoomService) {}

  private requireUserId(userId?: string): string {
    if (!userId) {
      throw new UnauthorizedException('Authentication required');
    }

    return userId;
  }

  @Post()
  create(
    @Headers('x-user-id') userId: string,
    @Body() dto: CreateRoomDto,
  ) {
    return this.roomService.create(
      this.requireUserId(userId),
      dto,
    );
  }

  // seeker tìm phòng (chỉ phòng đã được approved) 
  @Get()
  findAll(@Query() query: QueryRoomDto) {
    return this.roomService.findAll(query);
  }

  // landlord tìm các phòng do bản thân đã đăng
  @Get('mine')
  findMine(
    @Headers('x-user-id') userId: string,
    @Query() query: QueryRoomDto,
  ) {
    return this.roomService.findMine(
      this.requireUserId(userId),
      query,
    );
  }

  @Get(':id')
  findOne(
    @Param('id') id: string,
    @Headers('x-user-id') userId?: string,
  ) {
    return this.roomService.findOne(id, userId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Headers('x-user-id') userId: string,
    @Body() dto: UpdateRoomDto,
  ) {
    return this.roomService.update(
      id,
      this.requireUserId(userId),
      dto,
    );
  }

  // landlord chuyển trạng thái sang RENTED hoặc HIDDEN
  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Headers('x-user-id') userId: string,
    @Body() dto: UpdateRoomStatusDto,
  ) {
    return this.roomService.updateStatus(
      id,
      this.requireUserId(userId),
      dto,
    );
  }

  // admin kiểm duyệt phòng (APPROVED hoặc REJECTED)
  @Patch(':id/moderate')
  moderate(
    @Param('id') id: string,
    @Headers('x-user-id') adminId: string,
    @Body() dto: ModerateRoomDto,
  ) {
    return this.roomService.moderate(
      id,
      this.requireUserId(adminId),
      dto,
    );
  }

  @Delete(':id')
  remove(
    @Param('id') id: string,
    @Headers('x-user-id') userId: string,
  ) {
    return this.roomService.remove(
      id,
      this.requireUserId(userId),
    );
  }
}