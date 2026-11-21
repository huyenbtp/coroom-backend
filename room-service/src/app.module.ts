import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module.js';
import { RoomModule } from './room/room.module.js';
import { AmenityModule } from './amenity/amenity.module.js';

@Module({
  imports: [PrismaModule, RoomModule, AmenityModule],
})
export class AppModule {}
