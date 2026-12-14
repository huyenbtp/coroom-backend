import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ModerationStatus,
  RoomApprovalStatus,
  RoomStatus,
} from '../generated/prisma/client.js';
import type { UserGrpcClient } from '../grpc/user.grpc.client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { QueryRoomDto, RoomSortBy } from './dto/query-room.dto.js';
import { LandlordRoomStatus } from './dto/update-room-status.dto.js';
import { RoomService } from './room.service.js';

const createMockPrisma = () => ({
  room: {
    create: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  roomModerationLog: {
    create: vi.fn(),
  },
  amenity: {
    count: vi.fn(),
  },
  $transaction: vi.fn(),
});

type MockPrisma = ReturnType<typeof createMockPrisma>;

const createMockUserGrpcClient = () => ({
  getUserById: vi.fn(),
});

type MockUserGrpcClient = ReturnType<typeof createMockUserGrpcClient>;

const sampleLandlordProfile = {
  id: 'landlord-1',
  email: 'landlord@example.com',
  fullName: 'Nguyen Van A',
  phone: '0901234567',
  role: 'LANDLORD',
  avatarUrl: 'https://cdn.example.com/avatar.jpg',
  isVerified: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const sampleAmenities = [
  { id: 'amenity-1', name: 'Wifi', icon: 'wifi' },
  { id: 'amenity-2', name: 'May lanh', icon: 'ac' },
];

const makeRoom = (overrides: Record<string, unknown> = {}) => ({
  id: 'room-1',
  publicId: '000001',
  landlordId: 'landlord-1',
  posterNameSnapshot: 'Nguyen Van A',
  posterAvatarSnapshot: 'https://cdn.example.com/avatar.jpg',
  title: 'Phong tro quan 1',
  type: 'BOARDING_HOUSE' as const,
  description: 'Rong rai',
  price: 3500000,
  area: 25,
  address: '123 Le Loi',
  ward: 'Ben Thanh',
  district: 'Quan 1',
  city: 'Ho Chi Minh',
  latitude: null,
  longitude: null,
  maxOccupants: 2,
  allowSmoking: false,
  allowPets: false,
  approvalStatus: RoomApprovalStatus.PENDING,
  status: RoomStatus.PENDING,
  isRented: false,
  rejectionReason: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  amenities: [] as Array<{ amenity: { id: string; name: string; icon: string | null } }>,
  ...overrides,
});

const makeQuery = (overrides: Partial<QueryRoomDto> = {}): QueryRoomDto =>
  Object.assign(new QueryRoomDto(), overrides);

describe('RoomService', () => {
  let prisma: MockPrisma;
  let userGrpcClient: MockUserGrpcClient;
  let service: RoomService;

  beforeEach(() => {
    prisma = createMockPrisma();
    userGrpcClient = createMockUserGrpcClient();
    userGrpcClient.getUserById.mockResolvedValue(sampleLandlordProfile);
    service = new RoomService(
      prisma as unknown as PrismaService,
      userGrpcClient as unknown as UserGrpcClient,
    );
  });

  describe('create', () => {
    const createDto = {
      title: 'Phong tro quan 1',
      type: 'BOARDING_HOUSE' as const,
      price: 3500000,
      area: 25,
      address: '123 Le Loi',
      city: 'Ho Chi Minh',
    };

    it('creates a room with poster snapshot, default PENDING statuses, and isRented = false', async () => {
      prisma.room.create.mockResolvedValue(makeRoom());

      const result = await service.create('landlord-1', createDto);

      expect(prisma.amenity.count).not.toHaveBeenCalled();
      expect(userGrpcClient.getUserById).toHaveBeenCalledWith('landlord-1');
      expect(prisma.room.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            ...createDto,
            landlordId: 'landlord-1',
            posterNameSnapshot: 'Nguyen Van A',
            posterAvatarSnapshot: 'https://cdn.example.com/avatar.jpg',
            approvalStatus: RoomApprovalStatus.PENDING,
            status: RoomStatus.PENDING,
            isRented: false,
          }),
        }),
      );
      expect(result.posterNameSnapshot).toBe('Nguyen Van A');
      expect(result.posterAvatarSnapshot).toBe(
        'https://cdn.example.com/avatar.jpg',
      );
      expect(result.approvalStatus).toBe(RoomApprovalStatus.PENDING);
      expect(result.status).toBe(RoomStatus.PENDING);
      expect(result.isRented).toBe(false);
      expect(result.amenities).toEqual([]);
    });

    it('stores posterAvatarSnapshot as null when landlord has no avatarUrl', async () => {
      userGrpcClient.getUserById.mockResolvedValue({
        ...sampleLandlordProfile,
        avatarUrl: '',
      });
      prisma.room.create.mockResolvedValue(
        makeRoom({ posterAvatarSnapshot: null }),
      );

      const result = await service.create('landlord-1', createDto);

      expect(prisma.room.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            posterNameSnapshot: 'Nguyen Van A',
            posterAvatarSnapshot: null,
          }),
        }),
      );
      expect(result.posterAvatarSnapshot).toBeNull();
    });

    it('throws NotFoundException when landlord is not found in User Service', async () => {
      userGrpcClient.getUserById.mockRejectedValue({
        code: 5,
        details: 'User not found',
      });

      await expect(service.create('missing-landlord', createDto)).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.room.create).not.toHaveBeenCalled();
    });

    it('throws ServiceUnavailableException when User Service fails', async () => {
      userGrpcClient.getUserById.mockRejectedValue(
        new Error('UNAVAILABLE: connection refused'),
      );

      await expect(service.create('landlord-1', createDto)).rejects.toThrow(
        ServiceUnavailableException,
      );
      expect(prisma.room.create).not.toHaveBeenCalled();
    });

    it('validates amenities, links them on create, and flattens amenities in response', async () => {
      prisma.amenity.count.mockResolvedValue(2);
      prisma.room.create.mockResolvedValue(
        makeRoom({
          amenities: sampleAmenities.map((amenity) => ({ amenity })),
        }),
      );

      const result = await service.create('landlord-1', {
        ...createDto,
        amenityIds: ['amenity-1', 'amenity-2'],
      });

      expect(prisma.amenity.count).toHaveBeenCalledWith({
        where: { id: { in: ['amenity-1', 'amenity-2'] } },
      });
      expect(prisma.room.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            amenities: {
              create: [{ amenityId: 'amenity-1' }, { amenityId: 'amenity-2' }],
            },
          }),
        }),
      );
      expect(result.amenities).toEqual(sampleAmenities);
    });

    it('throws BadRequestException when any amenityId does not exist', async () => {
      prisma.amenity.count.mockResolvedValue(1);

      await expect(
        service.create('landlord-1', {
          ...createDto,
          amenityIds: ['amenity-1', 'missing-id'],
        }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.room.create).not.toHaveBeenCalled();
    });
  });

  describe('findPublic', () => {
    it('forces APPROVED + ACTIVE visibility regardless of query status params and includes rented rooms', async () => {
      const activeRentedRoom = makeRoom({
        approvalStatus: RoomApprovalStatus.APPROVED,
        status: RoomStatus.ACTIVE,
        isRented: true,
      });
      prisma.room.findMany.mockResolvedValue([activeRentedRoom]);
      prisma.room.count.mockResolvedValue(1);

      const result = await service.findPublic(
        makeQuery({
          status: RoomStatus.PENDING,
          approvalStatus: RoomApprovalStatus.REJECTED,
        }),
      );

      expect(prisma.room.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            approvalStatus: RoomApprovalStatus.APPROVED,
            status: RoomStatus.ACTIVE,
          },
        }),
      );
      expect(userGrpcClient.getUserById).not.toHaveBeenCalled();
      expect(result.data).toEqual([activeRentedRoom]);
      expect(result.meta).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
    });

    it('applies keyword and attribute filters together', async () => {
      prisma.room.findMany.mockResolvedValue([]);
      prisma.room.count.mockResolvedValue(0);

      await service.findPublic(
        makeQuery({
          q: '  Le Loi  ',
          landlordId: 'landlord-1',
          type: 'APARTMENT',
          city: 'Ho Chi Minh',
          district: 'Quan 1',
          minPrice: 2000000,
          maxPrice: 5000000,
          minArea: 20,
          maxArea: 40,
          occupants: 2,
          allowSmoking: false,
          allowPets: true,
          amenityIds: ['amenity-1', 'amenity-2'],
        }),
      );

      expect(prisma.room.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { publicId: { contains: 'Le Loi', mode: 'insensitive' } },
              { title: { contains: 'Le Loi', mode: 'insensitive' } },
              { address: { contains: 'Le Loi', mode: 'insensitive' } },
            ],
            landlordId: 'landlord-1',
            type: 'APARTMENT',
            city: { contains: 'Ho Chi Minh', mode: 'insensitive' },
            district: { contains: 'Quan 1', mode: 'insensitive' },
            price: { gte: 2000000, lte: 5000000 },
            area: { gte: 20, lte: 40 },
            maxOccupants: { gte: 2 },
            allowSmoking: false,
            allowPets: true,
            AND: [
              { amenities: { some: { amenityId: 'amenity-1' } } },
              { amenities: { some: { amenityId: 'amenity-2' } } },
            ],
            approvalStatus: RoomApprovalStatus.APPROVED,
            status: RoomStatus.ACTIVE,
          },
        }),
      );
    });

    it('ignores blank or whitespace-only keyword q', async () => {
      prisma.room.findMany.mockResolvedValue([]);
      prisma.room.count.mockResolvedValue(0);

      await service.findPublic(makeQuery({ q: '   ' }));

      const whereArg = prisma.room.findMany.mock.calls[0][0].where;
      expect(whereArg).not.toHaveProperty('OR');
    });

    it('throws BadRequestException when minPrice > maxPrice or minArea > maxArea', async () => {
      await expect(
        service.findPublic(makeQuery({ minPrice: 5000000, maxPrice: 3000000 })),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.findPublic(makeQuery({ minArea: 40, maxArea: 20 })),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.room.findMany).not.toHaveBeenCalled();
    });

    it.each([
      {
        sort: RoomSortBy.RELEVANCE,
        expectedOrderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
      },
      {
        sort: RoomSortBy.NEWEST,
        expectedOrderBy: [{ createdAt: 'desc' }],
      },
      {
        sort: RoomSortBy.OLDEST,
        expectedOrderBy: [{ createdAt: 'asc' }],
      },
      {
        sort: RoomSortBy.PRICE_ASC,
        expectedOrderBy: [{ price: 'asc' }, { createdAt: 'desc' }],
      },
      {
        sort: RoomSortBy.PRICE_DESC,
        expectedOrderBy: [{ price: 'desc' }, { createdAt: 'desc' }],
      },
    ])('applies $sort sorting', async ({ sort, expectedOrderBy }) => {
      prisma.room.findMany.mockResolvedValue([]);
      prisma.room.count.mockResolvedValue(0);

      await service.findPublic(makeQuery({ sort }));

      expect(prisma.room.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: expectedOrderBy }),
      );
    });

    it('paginates results and caps limit at 20', async () => {
      prisma.room.findMany.mockResolvedValue([]);
      prisma.room.count.mockResolvedValue(45);

      const result = await service.findPublic(
        makeQuery({ page: 2, limit: 50 }),
      );

      expect(prisma.room.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 20, take: 20 }),
      );
      expect(result.meta).toEqual({
        page: 2,
        limit: 20,
        total: 45,
        totalPages: 3,
      });
    });
  });

  describe('findAllForAdmin', () => {
    it('queries all rooms without forcing public status when no status filters are given', async () => {
      prisma.room.findMany.mockResolvedValue([]);
      prisma.room.count.mockResolvedValue(0);

      await service.findAllForAdmin(makeQuery({ q: 'Le Loi' }));

      expect(prisma.room.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { publicId: { contains: 'Le Loi', mode: 'insensitive' } },
              { title: { contains: 'Le Loi', mode: 'insensitive' } },
              { address: { contains: 'Le Loi', mode: 'insensitive' } },
            ],
          },
        }),
      );
    });

    it('filters by status, approvalStatus, and landlordId when provided', async () => {
      prisma.room.findMany.mockResolvedValue([]);
      prisma.room.count.mockResolvedValue(0);

      await service.findAllForAdmin(
        makeQuery({
          landlordId: 'landlord-2',
          approvalStatus: RoomApprovalStatus.REJECTED,
          status: RoomStatus.REJECTED,
        }),
      );

      expect(prisma.room.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            landlordId: 'landlord-2',
            approvalStatus: RoomApprovalStatus.REJECTED,
            status: RoomStatus.REJECTED,
          },
        }),
      );
    });
  });

  describe('findMine', () => {
    it('scopes by landlordId, orders by newest, and caps limit at 20', async () => {
      const myRooms = [makeRoom()];
      prisma.room.findMany.mockResolvedValue(myRooms);
      prisma.room.count.mockResolvedValue(25);

      const result = await service.findMine(
        'landlord-1',
        makeQuery({ page: 2, limit: 100 }),
      );

      expect(prisma.room.findMany).toHaveBeenCalledWith({
        where: { landlordId: 'landlord-1' },
        skip: 20,
        take: 20,
        orderBy: { createdAt: 'desc' },
      });
      expect(result).toEqual({
        data: myRooms,
        meta: { page: 2, limit: 20, total: 25, totalPages: 2 },
      });
    });

    it('applies keyword, status, and approvalStatus filters for the landlord', async () => {
      prisma.room.findMany.mockResolvedValue([]);
      prisma.room.count.mockResolvedValue(0);

      await service.findMine(
        'landlord-1',
        makeQuery({
          q: '000001',
          approvalStatus: RoomApprovalStatus.APPROVED,
          status: RoomStatus.HIDDEN,
        }),
      );

      expect(prisma.room.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { publicId: { contains: '000001', mode: 'insensitive' } },
              { title: { contains: '000001', mode: 'insensitive' } },
              { address: { contains: '000001', mode: 'insensitive' } },
            ],
            landlordId: 'landlord-1',
            approvalStatus: RoomApprovalStatus.APPROVED,
            status: RoomStatus.HIDDEN,
          },
        }),
      );
    });
  });

  describe('findPublicOne', () => {
    it('returns an APPROVED + ACTIVE room by publicId with flattened amenities (even if isRented = true)', async () => {
      prisma.room.findUnique.mockResolvedValue(
        makeRoom({
          approvalStatus: RoomApprovalStatus.APPROVED,
          status: RoomStatus.ACTIVE,
          isRented: true,
          amenities: [{ amenity: sampleAmenities[0] }],
        }),
      );

      const result = await service.findPublicOne('000001');

      expect(prisma.room.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { publicId: '000001' } }),
      );
      expect(result.publicId).toBe('000001');
      expect(result.isRented).toBe(true);
      expect(result.amenities).toEqual([sampleAmenities[0]]);
    });

    it('throws NotFoundException when room does not exist', async () => {
      prisma.room.findUnique.mockResolvedValue(null);

      await expect(service.findPublicOne('999999')).rejects.toThrow(
        NotFoundException,
      );
    });

    it.each([
      { approvalStatus: RoomApprovalStatus.PENDING, status: RoomStatus.PENDING },
      { approvalStatus: RoomApprovalStatus.APPROVED, status: RoomStatus.HIDDEN },
      { approvalStatus: RoomApprovalStatus.REJECTED, status: RoomStatus.REJECTED },
      { approvalStatus: RoomApprovalStatus.PENDING, status: RoomStatus.ACTIVE },
    ])(
      'throws NotFoundException for non-public state ($approvalStatus / $status)',
      async ({ approvalStatus, status }) => {
        prisma.room.findUnique.mockResolvedValue(
          makeRoom({ approvalStatus, status }),
        );

        await expect(service.findPublicOne('000001')).rejects.toThrow(
          NotFoundException,
        );
      },
    );
  });

  describe('findOneOfMine', () => {
    it('returns the room with moderationLogs and flattened amenities for its owner', async () => {
      const moderationLogs = [
        { id: 'log-1', status: ModerationStatus.REJECTED, reason: 'Thieu anh' },
      ];
      prisma.room.findUnique.mockResolvedValue(
        makeRoom({
          amenities: [{ amenity: sampleAmenities[0] }],
          moderationLogs,
        }),
      );

      const result = await service.findOneOfMine('000001', 'landlord-1');

      expect(prisma.room.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { publicId: '000001' },
          include: expect.objectContaining({
            moderationLogs: { orderBy: { createdAt: 'desc' } },
          }),
        }),
      );
      expect(result.amenities).toEqual([sampleAmenities[0]]);
      expect(result.moderationLogs).toEqual(moderationLogs);
    });

    it('throws NotFoundException when room does not exist or belongs to another landlord', async () => {
      prisma.room.findUnique.mockResolvedValue(null);
      await expect(
        service.findOneOfMine('000001', 'landlord-1'),
      ).rejects.toThrow(NotFoundException);

      prisma.room.findUnique.mockResolvedValue(makeRoom());
      await expect(
        service.findOneOfMine('000001', 'other-landlord'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('findOneForAdmin', () => {
    it('returns any room by publicId with moderationLogs and flattened amenities', async () => {
      prisma.room.findUnique.mockResolvedValue(
        makeRoom({
          amenities: [{ amenity: sampleAmenities[0] }],
          moderationLogs: [],
        }),
      );

      const result = await service.findOneForAdmin('000001');

      expect(prisma.room.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { publicId: '000001' },
          include: expect.objectContaining({
            moderationLogs: { orderBy: { createdAt: 'desc' } },
          }),
        }),
      );
      expect(result.publicId).toBe('000001');
      expect(result.amenities).toEqual([sampleAmenities[0]]);
    });

    it('throws NotFoundException when room does not exist', async () => {
      prisma.room.findUnique.mockResolvedValue(null);

      await expect(service.findOneForAdmin('999999')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('updates fields, resets moderation state to PENDING, preserves isRented, and leaves amenities unchanged when omitted', async () => {
      prisma.room.findUnique.mockResolvedValue(
        makeRoom({
          approvalStatus: RoomApprovalStatus.APPROVED,
          status: RoomStatus.ACTIVE,
          isRented: true,
          rejectionReason: 'Old reason',
        }),
      );
      prisma.room.update.mockResolvedValue(
        makeRoom({
          title: 'Updated title',
          isRented: true,
        }),
      );

      const result = await service.update('room-1', 'landlord-1', {
        title: 'Updated title',
      });

      const updateArg = prisma.room.update.mock.calls[0][0];
      expect(updateArg.where).toEqual({ id: 'room-1' });
      expect(updateArg.data).toEqual({
        title: 'Updated title',
        approvalStatus: RoomApprovalStatus.PENDING,
        status: RoomStatus.PENDING,
        rejectionReason: null,
      });
      expect(updateArg.data).not.toHaveProperty('isRented');
      expect(updateArg.data).not.toHaveProperty('amenities');
      expect(result.title).toBe('Updated title');
      expect(result.isRented).toBe(true);
    });

    it('replaces amenities when amenityIds is provided and clears them when empty array is passed', async () => {
      prisma.room.findUnique.mockResolvedValue(makeRoom());
      prisma.amenity.count.mockResolvedValue(2);
      prisma.room.update.mockResolvedValue(
        makeRoom({
          amenities: sampleAmenities.map((amenity) => ({ amenity })),
        }),
      );

      const withAmenities = await service.update('room-1', 'landlord-1', {
        amenityIds: ['amenity-1', 'amenity-2'],
      });

      expect(prisma.amenity.count).toHaveBeenCalledWith({
        where: { id: { in: ['amenity-1', 'amenity-2'] } },
      });
      expect(prisma.room.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            amenities: {
              deleteMany: {},
              create: [{ amenityId: 'amenity-1' }, { amenityId: 'amenity-2' }],
            },
          }),
        }),
      );
      expect(withAmenities.amenities).toEqual(sampleAmenities);

      // Empty array clears all amenities without querying amenity table
      prisma.amenity.count.mockClear();
      prisma.room.update.mockResolvedValue(makeRoom({ amenities: [] }));

      const cleared = await service.update('room-1', 'landlord-1', {
        amenityIds: [],
      });

      expect(prisma.amenity.count).not.toHaveBeenCalled();
      expect(prisma.room.update).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            amenities: { deleteMany: {}, create: [] },
          }),
        }),
      );
      expect(cleared.amenities).toEqual([]);
    });

    it('throws NotFoundException when room does not exist', async () => {
      prisma.room.findUnique.mockResolvedValue(null);

      await expect(
        service.update('missing-id', 'landlord-1', { title: 'New' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws ForbiddenException when landlord does not own the room', async () => {
      prisma.room.findUnique.mockResolvedValue(makeRoom());

      await expect(
        service.update('room-1', 'other-landlord', { title: 'Hack' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws BadRequestException when any amenityId does not exist', async () => {
      prisma.room.findUnique.mockResolvedValue(makeRoom());
      prisma.amenity.count.mockResolvedValue(0);

      await expect(
        service.update('room-1', 'landlord-1', { amenityIds: ['bad-id'] }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.room.update).not.toHaveBeenCalled();
    });
  });

  describe('updateStatus', () => {
    it.each([
      { from: RoomStatus.ACTIVE, to: LandlordRoomStatus.HIDDEN },
      { from: RoomStatus.HIDDEN, to: LandlordRoomStatus.ACTIVE },
    ])(
      'allows owner to change APPROVED room status from $from to $to',
      async ({ from, to }) => {
        prisma.room.findUnique.mockResolvedValue(
          makeRoom({
            approvalStatus: RoomApprovalStatus.APPROVED,
            status: from,
          }),
        );
        prisma.room.update.mockResolvedValue(
          makeRoom({
            approvalStatus: RoomApprovalStatus.APPROVED,
            status: to,
          }),
        );

        const result = await service.updateStatus('room-1', 'landlord-1', {
          status: to,
        });

        expect(prisma.room.update).toHaveBeenCalledWith({
          where: { id: 'room-1' },
          data: { status: to },
        });
        expect(result.status).toBe(to);
      },
    );

    it.each([RoomApprovalStatus.PENDING, RoomApprovalStatus.REJECTED])(
      'throws BadRequestException when approvalStatus is %s',
      async (approvalStatus) => {
        prisma.room.findUnique.mockResolvedValue(makeRoom({ approvalStatus }));

        await expect(
          service.updateStatus('room-1', 'landlord-1', {
            status: LandlordRoomStatus.HIDDEN,
          }),
        ).rejects.toThrow(BadRequestException);
        expect(prisma.room.update).not.toHaveBeenCalled();
      },
    );

    it('throws NotFoundException when room does not exist', async () => {
      prisma.room.findUnique.mockResolvedValue(null);

      await expect(
        service.updateStatus('missing-id', 'landlord-1', {
          status: LandlordRoomStatus.HIDDEN,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws ForbiddenException when landlord does not own the room', async () => {
      prisma.room.findUnique.mockResolvedValue(
        makeRoom({
          approvalStatus: RoomApprovalStatus.APPROVED,
          status: RoomStatus.ACTIVE,
        }),
      );

      await expect(
        service.updateStatus('room-1', 'other-landlord', {
          status: LandlordRoomStatus.HIDDEN,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('updateRented', () => {
    it.each([
      { status: RoomStatus.PENDING, isRented: true },
      { status: RoomStatus.ACTIVE, isRented: false },
      { status: RoomStatus.HIDDEN, isRented: true },
      { status: RoomStatus.REJECTED, isRented: true },
    ])(
      'updates isRented to $isRented on a $status room without changing status',
      async ({ status, isRented }) => {
        prisma.room.findUnique.mockResolvedValue(
          makeRoom({ status, isRented: !isRented }),
        );
        prisma.room.update.mockResolvedValue(makeRoom({ status, isRented }));

        const result = await service.updateRented('room-1', 'landlord-1', {
          isRented,
        });

        expect(prisma.room.update).toHaveBeenCalledWith({
          where: { id: 'room-1' },
          data: { isRented },
        });
        expect(result.isRented).toBe(isRented);
        expect(result.status).toBe(status);
      },
    );

    it('throws NotFoundException when room does not exist', async () => {
      prisma.room.findUnique.mockResolvedValue(null);

      await expect(
        service.updateRented('missing-id', 'landlord-1', { isRented: true }),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws ForbiddenException when landlord does not own the room', async () => {
      prisma.room.findUnique.mockResolvedValue(makeRoom());

      await expect(
        service.updateRented('room-1', 'other-landlord', { isRented: true }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('moderate', () => {
    it('approves a PENDING room in a transaction, sets ACTIVE, and logs moderation', async () => {
      prisma.room.findUnique.mockResolvedValue(makeRoom());
      const updatedRoom = makeRoom({
        approvalStatus: RoomApprovalStatus.APPROVED,
        status: RoomStatus.ACTIVE,
        rejectionReason: null,
        amenities: [{ amenity: sampleAmenities[0] }],
      });
      const log = {
        id: 'log-1',
        roomId: 'room-1',
        adminId: 'admin-1',
        status: ModerationStatus.APPROVED,
        reason: null,
      };
      prisma.$transaction.mockResolvedValue([updatedRoom, log]);

      const result = await service.moderate('room-1', 'admin-1', {
        status: ModerationStatus.APPROVED,
      });

      expect(prisma.room.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'room-1' },
          data: {
            approvalStatus: RoomApprovalStatus.APPROVED,
            status: RoomStatus.ACTIVE,
            rejectionReason: null,
          },
        }),
      );
      expect(prisma.roomModerationLog.create).toHaveBeenCalledWith({
        data: {
          roomId: 'room-1',
          adminId: 'admin-1',
          status: ModerationStatus.APPROVED,
          reason: null,
        },
      });
      expect(result.approvalStatus).toBe(RoomApprovalStatus.APPROVED);
      expect(result.status).toBe(RoomStatus.ACTIVE);
      expect(result.amenities).toEqual([sampleAmenities[0]]);
      expect(result.moderationLog).toEqual(log);
    });

    it('rejects a PENDING room in a transaction with trimmed reason and logs moderation', async () => {
      prisma.room.findUnique.mockResolvedValue(makeRoom());
      const updatedRoom = makeRoom({
        approvalStatus: RoomApprovalStatus.REJECTED,
        status: RoomStatus.REJECTED,
        rejectionReason: 'Thieu anh phong',
      });
      const log = {
        id: 'log-2',
        roomId: 'room-1',
        adminId: 'admin-1',
        status: ModerationStatus.REJECTED,
        reason: 'Thieu anh phong',
      };
      prisma.$transaction.mockResolvedValue([updatedRoom, log]);

      const result = await service.moderate('room-1', 'admin-1', {
        status: ModerationStatus.REJECTED,
        reason: '  Thieu anh phong  ',
      });

      expect(prisma.room.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'room-1' },
          data: {
            approvalStatus: RoomApprovalStatus.REJECTED,
            status: RoomStatus.REJECTED,
            rejectionReason: 'Thieu anh phong',
          },
        }),
      );
      expect(prisma.roomModerationLog.create).toHaveBeenCalledWith({
        data: {
          roomId: 'room-1',
          adminId: 'admin-1',
          status: ModerationStatus.REJECTED,
          reason: 'Thieu anh phong',
        },
      });
      expect(result.approvalStatus).toBe(RoomApprovalStatus.REJECTED);
      expect(result.status).toBe(RoomStatus.REJECTED);
      expect(result.moderationLog).toEqual(log);
    });

    it('throws NotFoundException when room does not exist', async () => {
      prisma.room.findUnique.mockResolvedValue(null);

      await expect(
        service.moderate('missing-id', 'admin-1', {
          status: ModerationStatus.APPROVED,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it.each([RoomApprovalStatus.APPROVED, RoomApprovalStatus.REJECTED])(
      'throws BadRequestException when room approvalStatus is %s',
      async (approvalStatus) => {
        prisma.room.findUnique.mockResolvedValue(makeRoom({ approvalStatus }));

        await expect(
          service.moderate('room-1', 'admin-1', {
            status: ModerationStatus.APPROVED,
          }),
        ).rejects.toThrow(BadRequestException);
        expect(prisma.$transaction).not.toHaveBeenCalled();
      },
    );

    it.each([undefined, '', '   '])(
      'throws BadRequestException when rejecting with blank reason (%j)',
      async (reason) => {
        prisma.room.findUnique.mockResolvedValue(makeRoom());

        await expect(
          service.moderate('room-1', 'admin-1', {
            status: ModerationStatus.REJECTED,
            reason,
          }),
        ).rejects.toThrow(BadRequestException);
        expect(prisma.$transaction).not.toHaveBeenCalled();
      },
    );
  });

  describe('remove', () => {
    it('deletes the room when owned by landlord', async () => {
      prisma.room.findUnique.mockResolvedValue(makeRoom());
      prisma.room.delete.mockResolvedValue(makeRoom());

      const result = await service.remove('room-1', 'landlord-1');

      expect(prisma.room.delete).toHaveBeenCalledWith({
        where: { id: 'room-1' },
      });
      expect(result).toEqual({ message: 'Room deleted successfully' });
    });

    it('throws NotFoundException when room does not exist', async () => {
      prisma.room.findUnique.mockResolvedValue(null);

      await expect(service.remove('missing-id', 'landlord-1')).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.room.delete).not.toHaveBeenCalled();
    });

    it('throws ForbiddenException when landlord does not own the room', async () => {
      prisma.room.findUnique.mockResolvedValue(makeRoom());

      await expect(
        service.remove('room-1', 'other-landlord'),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.room.delete).not.toHaveBeenCalled();
    });
  });
});
