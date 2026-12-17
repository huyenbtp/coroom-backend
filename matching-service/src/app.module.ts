import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module.js';
import { RoommateProfileModule } from './roommate-profile/roommate-profile.module.js';
import { MatchingModule } from './matching/matching.module.js';

@Module({
  imports: [PrismaModule, RoommateProfileModule, MatchingModule],
})
export class AppModule {}
