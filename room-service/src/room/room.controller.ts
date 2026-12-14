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
import { UpdateRoomRentedDto } from './dto/update-room-rented.dto.js';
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

  // Tìm kiếm phòng công khai (chỉ phòng ACTIVE đã được APPROVED)
  @Get()
  findPublic(@Query() query: QueryRoomDto) {
    return this.roomService.findPublic(query);
  }

  // Landlord tìm các phòng do bản thân đã đăng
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

  // Landlord xem chi tiết phòng do bản thân đăng theo publicId (kèm moderationLogs)
  @Get('mine/:publicId')
  findOneOfMine(
    @Param('publicId') publicId: string,
    @Headers('x-user-id') userId: string,
  ) {
    return this.roomService.findOneOfMine(
      publicId,
      this.requireUserId(userId),
    );
  }

  // Admin tìm kiếm tất cả phòng trên hệ thống
  @Get('admin')
  findAllForAdmin(
    @Headers('x-user-id') adminId: string,
    @Query() query: QueryRoomDto,
  ) {
    this.requireUserId(adminId);
    return this.roomService.findAllForAdmin(query);
  }

  // Admin xem chi tiết bất kỳ phòng nào trên hệ thống theo publicId
  @Get('admin/:publicId')
  findOneForAdmin(
    @Param('publicId') publicId: string,
    @Headers('x-user-id') adminId: string,
  ) {
    this.requireUserId(adminId);
    return this.roomService.findOneForAdmin(publicId);
  }

  // Xem chi tiết phòng công khai theo publicId (chỉ phòng ACTIVE đã được APPROVED)
  @Get(':publicId')
  findPublicOne(@Param('publicId') publicId: string) {
    return this.roomService.findPublicOne(publicId);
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

  // Landlord ẩn (HIDDEN) hoặc hiển thị lại (ACTIVE) bài đăng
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

  // Landlord đánh dấu phòng đã thuê / chưa thuê (isRented)
  @Patch(':id/rented')
  updateRented(
    @Param('id') id: string,
    @Headers('x-user-id') userId: string,
    @Body() dto: UpdateRoomRentedDto,
  ) {
    return this.roomService.updateRented(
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