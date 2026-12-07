import { ConfigModule } from '@nestjs/config';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { JwtAuthModule } from './common/jwt/jwt.module.js';
import { AuthController } from './auth.controller.js';
import { UserController } from './user.controller.js';
import { RoomController } from './room.controller.js';
import { AmenityController } from './amenity.controller.js';
import { MatchingController } from './matching.controller.js';
import { GatewayHttpModule } from './common/http/http.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    JwtAuthModule,
    GatewayHttpModule,
  ],
  controllers: [
    AppController,
    AuthController,
    UserController,
    RoomController,
    AmenityController,
    MatchingController,
  ],
  providers: [AppService],
})
export class AppModule { }
