import { Module } from '@nestjs/common';

import { RoomController } from './room.controller.js';
import { RoomService } from './room.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { UserGrpcClient } from '../grpc/user.grpc.client.js';

@Module({
  imports: [PrismaModule],
  controllers: [RoomController],
  providers: [RoomService, UserGrpcClient],
})
export class RoomModule {}