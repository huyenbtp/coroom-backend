import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module.js';
import { RoomModule } from './room/room.module.js';

@Module({
  imports: [PrismaModule, RoomModule],
})
export class AppModule {}
