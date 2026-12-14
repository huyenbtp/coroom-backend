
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

@Controller('rooms')
export class RoomController {
  constructor(
    private readonly httpClient: HttpClientService,
  ) {}

  // Tạo tin đăng phòng - chỉ LANDLORD
  @Post()
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('LANDLORD')
  create(
    @Req() req: Request & { user: any },
    @Body() body: any,
  ) {
    return this.httpClient.post(
      `${process.env.ROOM_SERVICE_URL}/rooms`,
      body,
      {
        'x-user-id': req.user.sub,
      },
    );
  }

  // Tìm kiếm phòng công khai (chỉ phòng ACTIVE đã được APPROVED)
  @Get()
  findPublic(@Query() query: Record<string, any>) {
    return this.httpClient.get(
      `${process.env.ROOM_SERVICE_URL}/rooms`,
      { params: query },
    );
  }

  // Lấy danh sách phòng do landlord đăng
  @Get('mine')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('LANDLORD')
  findMine(
    @Req() req: Request & { user: any },
    @Query() query: Record<string, any>,
  ) {
    return this.httpClient.get(
      `${process.env.ROOM_SERVICE_URL}/rooms/mine`,
      {
        params: query,
        headers: {
          'x-user-id': req.user.sub,
        },
      },
    );
  }

  // Xem chi tiết phòng của tôi theo publicId - chỉ chủ phòng
  @Get('mine/:publicId')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('LANDLORD')
  findOneOfMine(
    @Param('publicId') publicId: string,
    @Req() req: Request & { user: any },
  ) {
    return this.httpClient.get(
      `${process.env.ROOM_SERVICE_URL}/rooms/mine/${publicId}`,
      {
        headers: {
          'x-user-id': req.user.sub,
        },
      },
    );
  }

  // Tìm kiếm tất cả phòng trên hệ thống - chỉ ADMIN
  @Get('admin')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('ADMIN')
  findAllForAdmin(
    @Req() req: Request & { user: any },
    @Query() query: Record<string, any>,
  ) {
    return this.httpClient.get(
      `${process.env.ROOM_SERVICE_URL}/rooms/admin`,
      {
        params: query,
        headers: {
          'x-user-id': req.user.sub,
        },
      },
    );
  }

  // Xem chi tiết bất kỳ phòng nào trên hệ thống theo publicId - chỉ ADMIN
  @Get('admin/:publicId')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('ADMIN')
  findOneForAdmin(
    @Param('publicId') publicId: string,
    @Req() req: Request & { user: any },
  ) {
    return this.httpClient.get(
      `${process.env.ROOM_SERVICE_URL}/rooms/admin/${publicId}`,
      {
        headers: {
          'x-user-id': req.user.sub,
        },
      },
    );
  }

  // Xem chi tiết phòng công khai theo publicId (chỉ phòng ACTIVE đã được APPROVED)
  @Get(':publicId')
  findPublicOne(@Param('publicId') publicId: string) {
    return this.httpClient.get(
      `${process.env.ROOM_SERVICE_URL}/rooms/${publicId}`,
    );
  }

  // Cập nhật thông tin phòng - chỉ landlord
  @Patch(':id')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('LANDLORD')
  update(
    @Param('id') id: string,
    @Req() req: Request & { user: any },
    @Body() body: any,
  ) {
    return this.httpClient.patch(
      `${process.env.ROOM_SERVICE_URL}/rooms/${id}`,
      body,
      {
        'x-user-id': req.user.sub,
      },
    );
  }

  // Cập nhật trạng thái hiển thị phòng (ACTIVE / HIDDEN) - chỉ LANDLORD
  @Patch(':id/status')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('LANDLORD')
  updateStatus(
    @Param('id') id: string,
    @Req() req: Request & { user: any },
    @Body() body: any,
  ) {
    return this.httpClient.patch(
      `${process.env.ROOM_SERVICE_URL}/rooms/${id}/status`,
      body,
      {
        'x-user-id': req.user.sub,
      },
    );
  }

  // Cập nhật trạng thái cho thuê phòng (isRented) - chỉ LANDLORD
  @Patch(':id/rented')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('LANDLORD')
  updateRented(
    @Param('id') id: string,
    @Req() req: Request & { user: any },
    @Body() body: any,
  ) {
    return this.httpClient.patch(
      `${process.env.ROOM_SERVICE_URL}/rooms/${id}/rented`,
      body,
      {
        'x-user-id': req.user.sub,
      },
    );
  }

  // Kiểm duyệt phòng (duyệt / từ chối) - chỉ ADMIN
  @Patch(':id/moderate')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('ADMIN')
  moderate(
    @Param('id') id: string,
    @Req() req: Request & { user: any },
    @Body() body: any,
  ) {
    console.log("hit");
    
    return this.httpClient.patch(
      `${process.env.ROOM_SERVICE_URL}/rooms/${id}/moderate`,
      body,
      {
        'x-user-id': req.user.sub,
      },
    );
  }

  // Xóa tin đăng phòng
  @Delete(':id')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('LANDLORD')
  remove(
    @Param('id') id: string,
    @Req() req: Request & { user: any },
  ) {
    return this.httpClient.delete(
      `${process.env.ROOM_SERVICE_URL}/rooms/${id}`,
      {
        'x-user-id': req.user.sub,
      },
    );
  }
}
