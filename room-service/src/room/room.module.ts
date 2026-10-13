import { Module } from '@nestjs/common';

import { RoomController } from './room.controller.js';
import { RoomService } from './room.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  controllers: [RoomController],
  providers: [RoomService],
})
export class RoomModule {}