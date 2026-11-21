import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AmenityService {
  constructor(private readonly prisma: PrismaService) { }

  async create(dto: any) {
    return this.prisma.amenity.create({
      data: {
        ...dto,
      },
    });
  }

  findAll() {
    return this.prisma.amenity.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, icon: true },
    });
  }
}
