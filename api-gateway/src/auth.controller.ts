import {
  Body,
  Controller,
  Post,
  Res,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type {
  Response,
  Request,
} from 'express';
import { HttpClientService } from './common/http/http-client.service.js';
import {
  accessCookieOptions,
  refreshCookieOptions,
} from './common/cookie/cookie.config.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly httpClient: HttpClientService,
  ) { }

  @Post('register')
  register(@Body() body: any) {
    return this.httpClient.post(
      `${process.env.AUTH_SERVICE_URL}/auth/register`,
      body,
    );
  }

  @Post('verify-email')
  verifyEmail(@Body() body: any) {
    return this.httpClient.post(
      `${process.env.AUTH_SERVICE_URL}/auth/verify-email`,
      body,
    );
  }

  @Post('login')
  async login(
    @Body() body: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.httpClient.post<any>(
      `${process.env.AUTH_SERVICE_URL}/auth/login`,
      body,
    );

    res.cookie(
      'accessToken',
      result.accessToken,
      accessCookieOptions,
    );

    res.cookie(
      'refreshToken',
      result.refreshToken,
      refreshCookieOptions,
    );

    return {
      message: result.message,
      user: result.user,
    };
  }

  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken =
      req.cookies?.refreshToken;

    if (!refreshToken) {
      throw new UnauthorizedException(
        'Refresh token not found',
      );
    }

    const result = await this.httpClient.post<any>(
      `${process.env.AUTH_SERVICE_URL}/auth/refresh`,
      { refreshToken },
    );

    res.cookie(
      'accessToken',
      result.accessToken,
      accessCookieOptions,
    );

    res.cookie(
      'refreshToken',
      result.refreshToken,
      refreshCookieOptions,
    );

    return {
      message: 'Token refreshed successfully',
    };
  }

  @Post('logout')
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.clearCookie('accessToken', {
      ...accessCookieOptions,
      maxAge: undefined,
    });

    res.clearCookie('refreshToken', {
      ...refreshCookieOptions,
      maxAge: undefined,
    });

    return {
      message: 'Logout successful',
    };
  }
}