import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { UserGrpcClient } from '../grpc/user.grpc.client.js';
import { VerificationService } from '../verification/verification.service.js';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    UserGrpcClient,
    VerificationService,
  ],
})
export class AuthModule {}