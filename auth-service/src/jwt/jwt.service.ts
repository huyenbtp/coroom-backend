import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class JwtTokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) { }

  async generateAccessToken(payload: {
    sub: string;
    role: string;
  }) {
    return this.jwtService.signAsync(
      payload,
      {
        secret: this.configService.getOrThrow(
          'ACCESS_SECRET',
        ),
        expiresIn: '15m',
      });
  }

  async generateRefreshToken(payload: {
    sub: string;
    role: string;
  }) {
    return this.jwtService.signAsync(
      payload,
      {
        secret: this.configService.getOrThrow(
          'REFRESH_SECRET',
        ),
        expiresIn: '7d',
      },
    );
  }

  async verifyRefreshToken(token: string) {
    try {
      return await this.jwtService.verifyAsync(token, {
        secret: this.configService.getOrThrow(
          'REFRESH_SECRET',
        ),
      });
    } catch {
      throw new UnauthorizedException(
        'Invalid or expired refresh token',
      );
    }
  }
}