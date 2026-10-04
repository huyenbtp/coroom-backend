import { Module } from '@nestjs/common';
import { UserController } from './user.controller.js';
import { UserService } from './user.service.js';
import { UserGrpcController } from './user.grpc.controller.js';

@Module({
  controllers: [
    UserController,
    UserGrpcController,
  ],
  providers: [UserService]
})
export class UserModule {}
