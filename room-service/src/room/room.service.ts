import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { UserGrpcClient } from '../grpc/user.grpc.client.js';
import { CreateRoomDto } from './dto/create-room.dto.js';
import { UpdateRoomDto } from './dto/update-room.dto.js';
import { UpdateRoomStatusDto } from './dto/update-room-status.dto.js';
import { UpdateRoomRentedDto } from './dto/update-room-rented.dto.js';
import { ModerateRoomDto } from './dto/moderate-room.dto.js';
import { QueryRoomDto, RoomSortBy } from './dto/query-room.dto.js';

import {
  type Prisma,
  ModerationStatus,
  RoomApprovalStatus,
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

const roomWithDetails = {
  ...roomWithAmenities,
  moderationLogs: {
    orderBy: { createdAt: 'desc' },
  },
} satisfies Prisma.RoomInclude;

type RoomWithAmenities = Prisma.RoomGetPayload<{
  include: typeof roomWithAmenities;
}>;

@Injectable()
export class RoomService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly userGrpcClient: UserGrpcClient,
  ) {}

  async create(landlordId: string, dto: CreateRoomDto) {
    const { amenityIds, ...roomData } = dto;

    if (amenityIds?.length) {
      await this.ensureAmenitiesExist(amenityIds);
    }

    const posterSnapshot = await this.fetchPosterSnapshot(landlordId);

    const room = await this.prisma.room.create({
      data: {
        ...roomData,
        landlordId,
        posterNameSnapshot: posterSnapshot.posterNameSnapshot,
        posterAvatarSnapshot: posterSnapshot.posterAvatarSnapshot,
        approvalStatus: RoomApprovalStatus.PENDING,
        status: RoomStatus.PENDING,
        isRented: false,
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

  // Tìm kiếm phòng công khai (chỉ phòng ACTIVE đã được APPROVED - dành cho seeker và landlord)
  async findPublic(query: QueryRoomDto) {
    const where: Prisma.RoomWhereInput = {
      ...this.buildSearchWhere(query),
      approvalStatus: RoomApprovalStatus.APPROVED,
      status: RoomStatus.ACTIVE,
    };

    return this.paginateRooms(where, query);
  }

  // Admin tìm kiếm tất cả phòng trên hệ thống (mọi trạng thái, có thể lọc theo status, approvalStatus và landlordId)
  async findAllForAdmin(query: QueryRoomDto) {
    const where: Prisma.RoomWhereInput = {
      ...this.buildSearchWhere(query),
      ...(query.approvalStatus && { approvalStatus: query.approvalStatus }),
      ...(query.status && { status: query.status }),
    };

    return this.paginateRooms(where, query);
  }

  // Landlord tìm các phòng do bản thân đã đăng
  async findMine(landlordId: string, query: QueryRoomDto) {
    const { page = 1, limit = 10, status, approvalStatus, q } = query;
    const take = Math.min(limit, 20);

    const where: Prisma.RoomWhereInput = {
      ...this.buildKeywordWhere(q),
      landlordId,
      ...(approvalStatus && { approvalStatus }),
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

  // Xem chi tiết phòng công khai theo publicId (chỉ phòng ACTIVE đã được APPROVED)
  async findPublicOne(publicId: string) {
    const room = await this.prisma.room.findUnique({
      where: { publicId },
      include: roomWithAmenities,
    });

    if (
      !room ||
      room.status !== RoomStatus.ACTIVE ||
      room.approvalStatus !== RoomApprovalStatus.APPROVED
    ) {
      throw new NotFoundException('Room not found');
    }

    return this.toRoomResponse(room);
  }

  // Landlord xem chi tiết phòng do chính mình đăng theo publicId (mọi trạng thái, kèm moderationLogs)
  async findOneOfMine(publicId: string, landlordId: string) {
    const room = await this.prisma.room.findUnique({
      where: { publicId },
      include: roomWithDetails,
    });

    if (!room || room.landlordId !== landlordId) {
      throw new NotFoundException('Room not found');
    }

    return this.toRoomResponse(room);
  }

  // Admin xem chi tiết bất kỳ phòng nào trên hệ thống theo publicId (không giới hạn trạng thái hay chủ sở hữu)
  async findOneForAdmin(publicId: string) {
    const room = await this.prisma.room.findUnique({
      where: { publicId },
      include: roomWithDetails,
    });

    if (!room) {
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

    // Sửa thông tin phòng phải kiểm duyệt lại (giữ nguyên isRented).
    // amenityIds === undefined: giữ nguyên tiện nghi
    // amenityIds là mảng (kể cả rỗng): thay thế toàn bộ trong 1 lần ghi
    const room = await this.prisma.room.update({
      where: { id },
      data: {
        ...roomData,
        approvalStatus: RoomApprovalStatus.PENDING,
        status: RoomStatus.PENDING,
        rejectionReason: null,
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

  // Landlord ẩn (HIDDEN) hoặc hiển thị lại (ACTIVE) bài đăng đã được duyệt
  async updateStatus(
    id: string,
    landlordId: string,
    dto: UpdateRoomStatusDto,
  ) {
    const room = await this.ensureOwner(id, landlordId);

    if (room.approvalStatus !== RoomApprovalStatus.APPROVED) {
      throw new BadRequestException(
        'Only approved rooms can change display status',
      );
    }

    return this.prisma.room.update({
      where: { id },
      data: { status: dto.status },
    });
  }

  // Landlord đánh dấu phòng đã thuê / chưa thuê (độc lập với RoomStatus)
  async updateRented(
    id: string,
    landlordId: string,
    dto: UpdateRoomRentedDto,
  ) {
    await this.ensureOwner(id, landlordId);

    return this.prisma.room.update({
      where: { id },
      data: { isRented: dto.isRented },
    });
  }

  // Admin kiểm duyệt phòng (APPROVED -> ACTIVE, REJECTED -> REJECTED)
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

    if (room.approvalStatus !== RoomApprovalStatus.PENDING) {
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

    const isApproved = dto.status === ModerationStatus.APPROVED;
    const nextApprovalStatus = isApproved
      ? RoomApprovalStatus.APPROVED
      : RoomApprovalStatus.REJECTED;
    const nextStatus = isApproved
      ? RoomStatus.ACTIVE
      : RoomStatus.REJECTED;

    const [updatedRoom, moderationLog] = await this.prisma.$transaction([
      this.prisma.room.update({
        where: { id },
        data: {
          approvalStatus: nextApprovalStatus,
          status: nextStatus,
          rejectionReason: isApproved ? null : trimmedReason,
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

  // Lấy snapshot tên và avatar của người đăng từ User Service qua gRPC
  private async fetchPosterSnapshot(landlordId: string) {
    try {
      const user = await this.userGrpcClient.getUserById(landlordId);
      const posterNameSnapshot = user.fullName?.trim();

      if (!posterNameSnapshot) {
        throw new BadRequestException(
          'Landlord full name is required to post a room',
        );
      }

      return {
        posterNameSnapshot,
        posterAvatarSnapshot: user.avatarUrl?.trim() || null,
      };
    } catch (error: any) {
      if (error instanceof BadRequestException) {
        throw error;
      }

      if (error?.code === 5 || error?.details?.includes('User not found')) {
        throw new NotFoundException('Landlord not found');
      }

      throw new ServiceUnavailableException(
        'Unable to fetch landlord profile from User Service',
      );
    }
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
  private toRoomResponse<T extends RoomWithAmenities>(room: T) {
    return {
      ...room,
      amenities: room.amenities.map((item) => item.amenity),
    };
  }

  private buildKeywordWhere(q?: string): Prisma.RoomWhereInput {
    const keyword = q?.trim();
    if (!keyword) {
      return {};
    }

    return {
      OR: [
        {
          publicId: {
            contains: keyword,
            mode: 'insensitive' as const,
          },
        },
        {
          title: {
            contains: keyword,
            mode: 'insensitive' as const,
          },
        },
        {
          address: {
            contains: keyword,
            mode: 'insensitive' as const,
          },
        },
      ],
    };
  }

  private buildSearchWhere(query: QueryRoomDto): Prisma.RoomWhereInput {
    const {
      q,
      landlordId,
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
    } = query;

    if (
      minPrice !== undefined &&
      maxPrice !== undefined &&
      minPrice > maxPrice
    ) {
      throw new BadRequestException(
        'minPrice must not exceed maxPrice',
      );
    }

    if (
      minArea !== undefined &&
      maxArea !== undefined &&
      minArea > maxArea
    ) {
      throw new BadRequestException(
        'minArea must not exceed maxArea',
      );
    }

    return {
      ...this.buildKeywordWhere(q),
      ...(landlordId && { landlordId }),
      ...(type && { type }),
      ...(city && {
        city: {
          contains: city,
          mode: 'insensitive' as const,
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
  }

  private async paginateRooms(
    where: Prisma.RoomWhereInput,
    query: QueryRoomDto,
  ) {
    const {
      page = 1,
      limit = 10,
      sort = RoomSortBy.RELEVANCE,
    } = query;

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

      case RoomSortBy.OLDEST:
        return [{ createdAt: 'asc' }];

      case RoomSortBy.RELEVANCE:
      default:
        // Tạm thời: ưu tiên tin được cập nhật gần đây.
        // Khi có điểm phù hợp (lifestyle, khoảng cách...) thì thay thế ở đây.
        return [{ updatedAt: 'desc' }, { createdAt: 'desc' }];
    }
  }
}
