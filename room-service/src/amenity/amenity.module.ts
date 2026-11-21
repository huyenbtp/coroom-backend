import { Module } from '@nestjs/common';

import { AmenityController } from './amenity.controller.js';
import { AmenityService } from './amenity.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  controllers: [AmenityController],
  providers: [AmenityService],
})
export class AmenityModule { }
