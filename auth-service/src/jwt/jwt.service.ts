import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class JwtTokenService {
  constructor(private readonly jwtService: JwtService) { }

  async generateAccessToken(payload: {
    sub: string;
    role: string;
  }) {
    return this.jwtService.signAsync(payload);
  }
}