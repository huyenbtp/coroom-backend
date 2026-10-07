import {
  Body,
  Controller,
  Post,
} from '@nestjs/common';
import { HttpClientService } from './common/http/http-client.service.js';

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
  login(@Body() body: any) {
    return this.httpClient.post(
      `${process.env.AUTH_SERVICE_URL}/auth/login`,
      body,
    );
  }
}