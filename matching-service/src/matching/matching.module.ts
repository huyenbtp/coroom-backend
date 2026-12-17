import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { MatchingController } from './matching.controller.js';
import { MatchingEngine } from './matching.engine.js';
import { MatchingService } from './matching.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [MatchingController],
  providers: [MatchingEngine, MatchingService],
  exports: [MatchingEngine, MatchingService],
})
export class MatchingModule {}
