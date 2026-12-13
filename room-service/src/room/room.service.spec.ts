import 'reflect-metadata';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ModerationStatus,
  RoomApprovalStatus,
  RoomStatus,
} from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { QueryRoomDto } from './dto/query-room.dto.js';
import { UpdateRoomRentedDto } from './dto/update-room-rented.dto.js';
import {
  LandlordRoomStatus,
  UpdateRoomStatusDto,
} from './dto/update-room-status.dto.js';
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

const baseRoom = {
  id: 'room-1',
  landlordId: 'landlord-1',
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
  amenities: [],
};

describe('RoomService', () => {
  let prisma: MockPrisma;
  let service: RoomService;

  beforeEach(() => {
    prisma = createMockPrisma();
    service = new RoomService(prisma as unknown as PrismaService);
  });

  describe('create', () => {
    it('creates a room with PENDING approvalStatus, PENDING status, and isRented = false', async () => {
      prisma.room.create.mockResolvedValue(baseRoom);

      const result = await service.create('landlord-1', {
        title: 'Phong tro quan 1',
        type: 'BOARDING_HOUSE',
        price: 3500000,
        area: 25,
        address: '123 Le Loi',
        city: 'Ho Chi Minh',
      });

      expect(prisma.room.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            landlordId: 'landlord-1',
            approvalStatus: RoomApprovalStatus.PENDING,
            status: RoomStatus.PENDING,
            isRented: false,
          }),
        }),
      );
      expect(result.approvalStatus).toBe(RoomApprovalStatus.PENDING);
      expect(result.status).toBe(RoomStatus.PENDING);
      expect(result.isRented).toBe(false);
    });
  });

  describe('update (re-moderation)', () => {
    it('resets approvalStatus and status to PENDING and clears rejectionReason while preserving isRented', async () => {
      prisma.room.findUnique.mockResolvedValue({
        ...baseRoom,
        approvalStatus: RoomApprovalStatus.APPROVED,
        status: RoomStatus.ACTIVE,
        isRented: true,
        rejectionReason: 'Old reason',
      });
      prisma.room.update.mockResolvedValue({
        ...baseRoom,
        title: 'Updated title',
        approvalStatus: RoomApprovalStatus.PENDING,
        status: RoomStatus.PENDING,
        isRented: true,
        rejectionReason: null,
      });

      const result = await service.update('room-1', 'landlord-1', {
        title: 'Updated title',
      });

      const updateCall = prisma.room.update.mock.calls[0][0];
      expect(updateCall.data).toMatchObject({
        title: 'Updated title',
        approvalStatus: RoomApprovalStatus.PENDING,
        status: RoomStatus.PENDING,
        rejectionReason: null,
      });
      expect(updateCall.data).not.toHaveProperty('isRented');
      expect(result.status).toBe(RoomStatus.PENDING);
      expect(result.approvalStatus).toBe(RoomApprovalStatus.PENDING);
      expect(result.isRented).toBe(true);
    });

    it('rejects editing when landlord does not own the room', async () => {
      prisma.room.findUnique.mockResolvedValue(baseRoom);

      await expect(
        service.update('room-1', 'other-landlord', { title: 'Hack' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('updateStatus (ACTIVE / HIDDEN)', () => {
    it('allows landlord to hide an APPROVED room', async () => {
      prisma.room.findUnique.mockResolvedValue({
        ...baseRoom,
        approvalStatus: RoomApprovalStatus.APPROVED,
        status: RoomStatus.ACTIVE,
      });
      prisma.room.update.mockResolvedValue({
        ...baseRoom,
        approvalStatus: RoomApprovalStatus.APPROVED,
        status: RoomStatus.HIDDEN,
      });

      const result = await service.updateStatus('room-1', 'landlord-1', {
        status: LandlordRoomStatus.HIDDEN,
      });

      expect(prisma.room.update).toHaveBeenCalledWith({
        where: { id: 'room-1' },
        data: { status: LandlordRoomStatus.HIDDEN },
      });
      expect(result.status).toBe(RoomStatus.HIDDEN);
    });

    it('allows landlord to reactivate a HIDDEN room that is APPROVED', async () => {
      prisma.room.findUnique.mockResolvedValue({
        ...baseRoom,
        approvalStatus: RoomApprovalStatus.APPROVED,
        status: RoomStatus.HIDDEN,
      });
      prisma.room.update.mockResolvedValue({
        ...baseRoom,
        approvalStatus: RoomApprovalStatus.APPROVED,
        status: RoomStatus.ACTIVE,
      });

      const result = await service.updateStatus('room-1', 'landlord-1', {
        status: LandlordRoomStatus.ACTIVE,
      });

      expect(prisma.room.update).toHaveBeenCalledWith({
        where: { id: 'room-1' },
        data: { status: LandlordRoomStatus.ACTIVE },
      });
      expect(result.status).toBe(RoomStatus.ACTIVE);
    });

    it('forbids activating or hiding a PENDING room', async () => {
      prisma.room.findUnique.mockResolvedValue({
        ...baseRoom,
        approvalStatus: RoomApprovalStatus.PENDING,
        status: RoomStatus.PENDING,
      });

      await expect(
        service.updateStatus('room-1', 'landlord-1', {
          status: LandlordRoomStatus.ACTIVE,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.updateStatus('room-1', 'landlord-1', {
          status: LandlordRoomStatus.HIDDEN,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('forbids activating or hiding a REJECTED room', async () => {
      prisma.room.findUnique.mockResolvedValue({
        ...baseRoom,
        approvalStatus: RoomApprovalStatus.REJECTED,
        status: RoomStatus.REJECTED,
      });

      await expect(
        service.updateStatus('room-1', 'landlord-1', {
          status: LandlordRoomStatus.ACTIVE,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.updateStatus('room-1', 'landlord-1', {
          status: LandlordRoomStatus.HIDDEN,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('checks room ownership before updating status', async () => {
      prisma.room.findUnique.mockResolvedValue({
        ...baseRoom,
        approvalStatus: RoomApprovalStatus.APPROVED,
        status: RoomStatus.ACTIVE,
      });

      await expect(
        service.updateStatus('room-1', 'other-landlord', {
          status: LandlordRoomStatus.HIDDEN,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('updateRented (independent of RoomStatus)', () => {
    it.each([
      RoomStatus.PENDING,
      RoomStatus.ACTIVE,
      RoomStatus.HIDDEN,
      RoomStatus.REJECTED,
    ])('allows toggling isRented on a %s room without changing status', async (status) => {
      prisma.room.findUnique.mockResolvedValue({
        ...baseRoom,
        status,
        isRented: false,
      });
      prisma.room.update.mockResolvedValue({
        ...baseRoom,
        status,
        isRented: true,
      });

      const result = await service.updateRented('room-1', 'landlord-1', {
        isRented: true,
      });

      expect(prisma.room.update).toHaveBeenCalledWith({
        where: { id: 'room-1' },
        data: { isRented: true },
      });
      expect(result.isRented).toBe(true);
      expect(result.status).toBe(status);
    });

    it('allows marking room as not rented (isRented = false)', async () => {
      prisma.room.findUnique.mockResolvedValue({
        ...baseRoom,
        approvalStatus: RoomApprovalStatus.APPROVED,
        status: RoomStatus.ACTIVE,
        isRented: true,
      });
      prisma.room.update.mockResolvedValue({
        ...baseRoom,
        approvalStatus: RoomApprovalStatus.APPROVED,
        status: RoomStatus.ACTIVE,
        isRented: false,
      });

      const result = await service.updateRented('room-1', 'landlord-1', {
        isRented: false,
      });

      expect(prisma.room.update).toHaveBeenCalledWith({
        where: { id: 'room-1' },
        data: { isRented: false },
      });
      expect(result.isRented).toBe(false);
    });

    it('checks ownership before updating isRented', async () => {
      prisma.room.findUnique.mockResolvedValue(baseRoom);

      await expect(
        service.updateRented('room-1', 'other-landlord', { isRented: true }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('moderate (Admin)', () => {
    it('approves a PENDING room -> approvalStatus = APPROVED, status = ACTIVE, logs moderation', async () => {
      prisma.room.findUnique.mockResolvedValue(baseRoom);
      const updatedRoom = {
        ...baseRoom,
        approvalStatus: RoomApprovalStatus.APPROVED,
        status: RoomStatus.ACTIVE,
        rejectionReason: null,
      };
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
      expect(result.moderationLog).toEqual(log);
    });

    it('rejects a PENDING room -> approvalStatus = REJECTED, status = REJECTED, logs reason', async () => {
      prisma.room.findUnique.mockResolvedValue(baseRoom);
      const updatedRoom = {
        ...baseRoom,
        approvalStatus: RoomApprovalStatus.REJECTED,
        status: RoomStatus.REJECTED,
        rejectionReason: 'Thieu anh phong',
      };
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
          data: {
            approvalStatus: RoomApprovalStatus.REJECTED,
            status: RoomStatus.REJECTED,
            rejectionReason: 'Thieu anh phong',
          },
        }),
      );
      expect(result.approvalStatus).toBe(RoomApprovalStatus.REJECTED);
      expect(result.status).toBe(RoomStatus.REJECTED);
      expect(result.moderationLog).toEqual(log);
    });

    it('forbids moderating a room whose approvalStatus is not PENDING', async () => {
      prisma.room.findUnique.mockResolvedValue({
        ...baseRoom,
        approvalStatus: RoomApprovalStatus.APPROVED,
        status: RoomStatus.ACTIVE,
      });

      await expect(
        service.moderate('room-1', 'admin-1', {
          status: ModerationStatus.APPROVED,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('requires non-empty reason when rejecting', async () => {
      prisma.room.findUnique.mockResolvedValue(baseRoom);

      await expect(
        service.moderate('room-1', 'admin-1', {
          status: ModerationStatus.REJECTED,
          reason: '   ',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('public visibility (Seeker/Public)', () => {
    it('findPublic forces approvalStatus = APPROVED and status = ACTIVE regardless of query params', async () => {
      const rentedActiveRoom = {
        ...baseRoom,
        approvalStatus: RoomApprovalStatus.APPROVED,
        status: RoomStatus.ACTIVE,
        isRented: true,
      };
      prisma.room.findMany.mockResolvedValue([rentedActiveRoom]);
      prisma.room.count.mockResolvedValue(1);

      const query = plainToInstance(QueryRoomDto, {
        status: RoomStatus.PENDING,
        approvalStatus: RoomApprovalStatus.REJECTED,
      });

      const result = await service.findPublic(query);

      expect(prisma.room.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            approvalStatus: RoomApprovalStatus.APPROVED,
            status: RoomStatus.ACTIVE,
          }),
        }),
      );
      expect(result.data).toHaveLength(1);
      expect(result.data[0].isRented).toBe(true);
    });

    it('findPublicOne returns an ACTIVE + APPROVED room even when isRented = true', async () => {
      prisma.room.findUnique.mockResolvedValue({
        ...baseRoom,
        approvalStatus: RoomApprovalStatus.APPROVED,
        status: RoomStatus.ACTIVE,
        isRented: true,
      });

      const result = await service.findPublicOne('room-1');
      expect(result.status).toBe(RoomStatus.ACTIVE);
      expect(result.isRented).toBe(true);
    });

    it.each([
      { approvalStatus: RoomApprovalStatus.PENDING, status: RoomStatus.PENDING },
      { approvalStatus: RoomApprovalStatus.APPROVED, status: RoomStatus.HIDDEN },
      { approvalStatus: RoomApprovalStatus.REJECTED, status: RoomStatus.REJECTED },
      { approvalStatus: RoomApprovalStatus.PENDING, status: RoomStatus.ACTIVE },
    ])(
      'findPublicOne throws NotFoundException for non-public state ($approvalStatus / $status)',
      async ({ approvalStatus, status }) => {
        prisma.room.findUnique.mockResolvedValue({
          ...baseRoom,
          approvalStatus,
          status,
        });

        await expect(service.findPublicOne('room-1')).rejects.toThrow(
          NotFoundException,
        );
      },
    );
  });

  describe('DTO validation', () => {
    it('UpdateRoomStatusDto allows ACTIVE and HIDDEN, rejects old RENTED and APPROVED', async () => {
      expect(
        await validate(
          plainToInstance(UpdateRoomStatusDto, { status: 'ACTIVE' }),
        ),
      ).toHaveLength(0);
      expect(
        await validate(
          plainToInstance(UpdateRoomStatusDto, { status: 'HIDDEN' }),
        ),
      ).toHaveLength(0);
      expect(
        (
          await validate(
            plainToInstance(UpdateRoomStatusDto, { status: 'RENTED' }),
          )
        ).length,
      ).toBeGreaterThan(0);
      expect(
        (
          await validate(
            plainToInstance(UpdateRoomStatusDto, { status: 'APPROVED' }),
          )
        ).length,
      ).toBeGreaterThan(0);
    });

    it('UpdateRoomRentedDto validates boolean isRented', async () => {
      expect(
        await validate(
          plainToInstance(UpdateRoomRentedDto, { isRented: true }),
        ),
      ).toHaveLength(0);
      expect(
        await validate(
          plainToInstance(UpdateRoomRentedDto, { isRented: false }),
        ),
      ).toHaveLength(0);
      expect(
        (
          await validate(
            plainToInstance(UpdateRoomRentedDto, { isRented: 'true' }),
          )
        ).length,
      ).toBeGreaterThan(0);
    });

    it('QueryRoomDto accepts new RoomStatus & RoomApprovalStatus and rejects old RENTED/APPROVED status', async () => {
      expect(
        await validate(
          plainToInstance(QueryRoomDto, {
            status: 'ACTIVE',
            approvalStatus: 'APPROVED',
          }),
        ),
      ).toHaveLength(0);

      expect(
        (
          await validate(
            plainToInstance(QueryRoomDto, { status: 'RENTED' }),
          )
        ).length,
      ).toBeGreaterThan(0);

      expect(
        (
          await validate(
            plainToInstance(QueryRoomDto, { status: 'APPROVED' }),
          )
        ).length,
      ).toBeGreaterThan(0);

      // isRented is intentionally not supported as a query filter
      const nonWhitelisted = await validate(
        plainToInstance(QueryRoomDto, { isRented: 'false' }),
        { whitelist: true, forbidNonWhitelisted: true },
      );
      expect(nonWhitelisted.length).toBeGreaterThan(0);

      // q is trimmed and valid
      const withKeyword = plainToInstance(QueryRoomDto, { q: '  Le Loi  ' });
      expect(await validate(withKeyword)).toHaveLength(0);
      expect(withKeyword.q).toBe('Le Loi');
    });
  });

  describe('keyword search (q)', () => {
    const expectedOr = [
      { title: { contains: 'Le Loi', mode: 'insensitive' } },
      { address: { contains: 'Le Loi', mode: 'insensitive' } },
    ];

    it('filters by title or address in findPublic', async () => {
      prisma.room.findMany.mockResolvedValue([]);
      prisma.room.count.mockResolvedValue(0);

      const query = plainToInstance(QueryRoomDto, { q: '  Le Loi  ' });
      await service.findPublic(query);

      expect(prisma.room.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expectedOr,
            approvalStatus: RoomApprovalStatus.APPROVED,
            status: RoomStatus.ACTIVE,
          }),
        }),
      );
    });

    it('filters by title or address in findAllForAdmin', async () => {
      prisma.room.findMany.mockResolvedValue([]);
      prisma.room.count.mockResolvedValue(0);

      const query = plainToInstance(QueryRoomDto, { q: 'Le Loi' });
      await service.findAllForAdmin(query);

      expect(prisma.room.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expectedOr,
          }),
        }),
      );
    });

    it('filters by title or address in findMine', async () => {
      prisma.room.findMany.mockResolvedValue([]);
      prisma.room.count.mockResolvedValue(0);

      const query = plainToInstance(QueryRoomDto, { q: 'Le Loi' });
      await service.findMine('landlord-1', query);

      expect(prisma.room.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            landlordId: 'landlord-1',
            OR: expectedOr,
          }),
        }),
      );
    });

    it('ignores blank or whitespace-only q', async () => {
      prisma.room.findMany.mockResolvedValue([]);
      prisma.room.count.mockResolvedValue(0);

      const query = plainToInstance(QueryRoomDto, { q: '   ' });
      await service.findPublic(query);

      const whereArg = prisma.room.findMany.mock.calls[0][0].where;
      expect(whereArg).not.toHaveProperty('OR');
    });
  });
});
