import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { CreateRoomDto } from './dto/create-room.dto.js';
import { UpdateRoomDto } from './dto/update-room.dto.js';
import { UpdateRoomStatusDto } from './dto/update-room-status.dto.js';
import { ModerateRoomDto } from './dto/moderate-room.dto.js';
import { QueryRoomDto, RoomSortBy } from './dto/query-room.dto.js';

import {
  type Prisma,
  ModerationStatus,
  RoomStatus,
} from '../generated/prisma/client.js';

// Chỉ lấy các cột cần của tiện nghi
const roomWithAmenities = {
  amenities: {
    select: {
      amenity: {
        select: { id: true, name: true, icon: true },
      },
    },
  },
} satisfies Prisma.RoomInclude;

type RoomWithAmenities = Prisma.RoomGetPayload<{
  include: typeof roomWithAmenities;
}>;

@Injectable()
export class RoomService {
  constructor(private readonly prisma: PrismaService) { }

  async create(landlordId: string, dto: CreateRoomDto) {
    const { amenityIds, ...roomData } = dto;

    if (amenityIds?.length) {
      await this.ensureAmenitiesExist(amenityIds);
    }

    const room = await this.prisma.room.create({
      data: {
        ...roomData,
        landlordId,
        status: RoomStatus.PENDING,
        ...(amenityIds?.length && {
          amenities: {
            create: amenityIds.map((amenityId) => ({ amenityId })),
          },
        }),
      },
      include: roomWithAmenities,
    });

    return this.toRoomResponse(room);
  }

  // seeker tìm phòng (chỉ phòng đã được approved) 
  async findAll(query: QueryRoomDto) {
    const {
      type,
      city,
      district,
      minPrice,
      maxPrice,
      minArea,
      maxArea,
      occupants,
      allowSmoking,
      allowPets,
      amenityIds,
      page = 1,
      limit = 10,
      sort = RoomSortBy.RELEVANCE,
    } = query;

    if (minPrice !== undefined && maxPrice !== undefined &&
      minPrice > maxPrice) {
      throw new BadRequestException(
        'minPrice must not exceed maxPrice',
      );
    }

    if (minArea !== undefined && maxArea !== undefined &&
      minArea > maxArea) {
      throw new BadRequestException(
        'minArea must not exceed maxArea',
      );
    }

    const where: Prisma.RoomWhereInput = {
      status: RoomStatus.APPROVED,
      ...(type && { type }),
      ...(city && {
        city: {
          contains: city,
          mode: 'insensitive' as const
        },
      }),
      ...(district && {
        district: {
          contains: district,
          mode: 'insensitive' as const,
        },
      }),
      ...((minPrice !== undefined || maxPrice !== undefined) && {
        price: {
          ...(minPrice !== undefined && { gte: minPrice }),
          ...(maxPrice !== undefined && { lte: maxPrice }),
        },
      }),
      ...((minArea !== undefined || maxArea !== undefined) && {
        area: {
          ...(minArea !== undefined && { gte: minArea }),
          ...(maxArea !== undefined && { lte: maxArea }),
        },
      }),
      ...(occupants !== undefined && {
        maxOccupants: { gte: occupants },
      }),
      ...(allowSmoking !== undefined && { allowSmoking }),
      ...(allowPets !== undefined && { allowPets }),
      // Phòng phải có tất cả tiện nghi đã chọn
      ...(amenityIds?.length && {
        AND: amenityIds.map((amenityId) => ({
          amenities: { some: { amenityId } },
        })),
      }),
    };

    const take = Math.min(limit, 20);

    const [data, total] = await Promise.all([
      this.prisma.room.findMany({
        where,
        skip: (page - 1) * take,
        take,
        orderBy: this.buildOrderBy(sort),
      }),
      this.prisma.room.count({ where }),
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

  // landlord tìm các phòng do bản thân đã đăng
  async findMine(landlordId: string, query: QueryRoomDto) {
    const { page = 1, limit = 10, status } = query;
    const take = Math.min(limit, 20);

    const where = {
      landlordId,
      ...(status && { status }),
    };

    const [data, total] = await Promise.all([
      this.prisma.room.findMany({
        where,
        skip: (page - 1) * take,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.room.count({ where }),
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

  async findOne(id: string, requesterId?: string) {
    const room = await this.prisma.room.findUnique({
      where: { id },
      include: roomWithAmenities,
    });

    if (!room) {
      throw new NotFoundException('Room not found');
    }

    // Tin chưa được duyệt chỉ hiển thị với chủ sở hữu.
    if (
      room.status !== RoomStatus.APPROVED &&
      room.landlordId !== requesterId
    ) {
      throw new NotFoundException('Room not found');
    }

    return this.toRoomResponse(room);
  }

  async update(
    id: string,
    landlordId: string,
    dto: UpdateRoomDto,
  ) {
    const { amenityIds, ...roomData } = dto;

    await this.ensureOwner(id, landlordId);

    if (amenityIds?.length) {
      await this.ensureAmenitiesExist(amenityIds);
    }

    // amenityIds === undefined: giữ nguyên tiện nghi
    // amenityIds là mảng (kể cả rỗng): thay thế toàn bộ trong 1 lần ghi
    const room = await this.prisma.room.update({
      where: { id },
      data: {
        ...roomData,
        ...(amenityIds !== undefined && {
          amenities: {
            deleteMany: {},
            create: amenityIds.map((amenityId) => ({ amenityId })),
          },
        }),
      },
      include: roomWithAmenities,
    });

    return this.toRoomResponse(room);
  }

  // landlord chuyển trạng thái sang RENTED hoặc HIDDEN
  async updateStatus(
    id: string,
    landlordId: string,
    dto: UpdateRoomStatusDto,
  ) {
    const room = await this.ensureOwner(id, landlordId);

    if (
      room.status !== RoomStatus.APPROVED &&
      room.status !== RoomStatus.RENTED &&
      room.status !== RoomStatus.HIDDEN
    ) {
      throw new BadRequestException(
        'This room status cannot be changed by the landlord',
      );
    }

    return this.prisma.room.update({
      where: { id },
      data: { status: dto.status },
    });
  }

  // admin kiểm duyệt phòng (APPROVED hoặc REJECTED)
  async moderate(
    id: string,
    adminId: string,
    dto: ModerateRoomDto,
  ) {
    const room = await this.prisma.room.findUnique({
      where: { id },
    });

    if (!room) {
      throw new NotFoundException('Room not found');
    }

    if (room.status !== RoomStatus.PENDING) {
      throw new BadRequestException(
        'Only pending rooms can be moderated',
      );
    }

    const trimmedReason = dto.reason?.trim() || null;

    if (dto.status === ModerationStatus.REJECTED && !trimmedReason) {
      throw new BadRequestException(
        'Rejection reason is required when rejecting a room',
      );
    }

    const nextStatus =
      dto.status === ModerationStatus.APPROVED
        ? RoomStatus.APPROVED
        : RoomStatus.REJECTED;

    const [updatedRoom, moderationLog] = await this.prisma.$transaction([
      this.prisma.room.update({
        where: { id },
        data: {
          status: nextStatus,
          rejectionReason:
            dto.status === ModerationStatus.REJECTED ? trimmedReason : null,
        },
        include: roomWithAmenities,
      }),
      this.prisma.roomModerationLog.create({
        data: {
          roomId: id,
          adminId,
          status: dto.status,
          reason: trimmedReason,
        },
      }),
    ]);

    return {
      ...this.toRoomResponse(updatedRoom),
      moderationLog,
    };
  }

  async remove(id: string, landlordId: string) {
    await this.ensureOwner(id, landlordId);

    await this.prisma.room.delete({
      where: { id },
    });

    return { message: 'Room deleted successfully' };
  }

  private async ensureOwner(id: string, landlordId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id },
    });

    if (!room) {
      throw new NotFoundException('Room not found');
    }

    if (room.landlordId !== landlordId) {
      throw new ForbiddenException(
        'You do not own this room',
      );
    }

    return room;
  }

  // Mọi amenityId phải tồn tại (đã đảm bảo không trùng ở DTO)
  private async ensureAmenitiesExist(amenityIds: string[]) {
    const count = await this.prisma.amenity.count({
      where: { id: { in: amenityIds } },
    });

    if (count !== amenityIds.length) {
      throw new BadRequestException(
        'One or more amenities do not exist',
      );
    }
  }

  // [{ amenity: {...} }] -> [{ id, name, icon }]
  private toRoomResponse(room: RoomWithAmenities) {
    return {
      ...room,
      amenities: room.amenities.map((item) => item.amenity),
    };
  }

  private buildOrderBy(
    sort: RoomSortBy,
  ): Prisma.RoomOrderByWithRelationInput[] {
    switch (sort) {
      case RoomSortBy.PRICE_ASC:
        return [{ price: 'asc' }, { createdAt: 'desc' }];

      case RoomSortBy.PRICE_DESC:
        return [{ price: 'desc' }, { createdAt: 'desc' }];

      case RoomSortBy.NEWEST:
        return [{ createdAt: 'desc' }];

      case RoomSortBy.RELEVANCE:
      default:
        // Tạm thời: ưu tiên tin được cập nhật gần đây.
        // Khi có điểm phù hợp (lifestyle, khoảng cách...) thì thay thế ở đây.
        return [{ updatedAt: 'desc' }, { createdAt: 'desc' }];
    }
  }
}
