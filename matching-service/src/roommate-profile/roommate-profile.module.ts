import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { RoommateProfileController } from './roommate-profile.controller.js';
import { RoommateProfileService } from './roommate-profile.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [RoommateProfileController],
  providers: [RoommateProfileService],
  exports: [RoommateProfileService],
})
export class RoommateProfileModule {}
