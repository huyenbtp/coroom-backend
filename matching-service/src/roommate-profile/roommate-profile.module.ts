import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { MatchingModule } from '../matching/matching.module.js';
import { RoommateProfileController } from './roommate-profile.controller.js';
import { RoommateProfileService } from './roommate-profile.service.js';

@Module({
  imports: [PrismaModule, MatchingModule],
  controllers: [RoommateProfileController],
  providers: [RoommateProfileService],
  exports: [RoommateProfileService],
})
export class RoommateProfileModule {}
