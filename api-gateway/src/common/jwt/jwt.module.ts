import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtGuard } from './jwt.guard.js';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Module({
  imports: [
    ConfigModule,

    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (
        configService: ConfigService,
      ) => ({
        secret: configService.getOrThrow<string>(
          'ACCESS_SECRET',
        ),
      }),
    }),
  ],
  providers: [JwtGuard],
  exports: [
    JwtGuard,
    JwtModule,
  ],
})
export class JwtAuthModule { }