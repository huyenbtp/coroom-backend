import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module.js';
import { RoommateProfileModule } from './roommate-profile/roommate-profile.module.js';

@Module({
  imports: [PrismaModule, RoommateProfileModule],
})
export class AppModule {}
