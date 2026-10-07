import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';

import { HttpClientService } from './common/http/http-client.service.js';
import { JwtGuard } from './common/jwt/jwt.guard.js';

@Controller('users')
@UseGuards(JwtGuard)
export class UserController {
  constructor(
    private readonly httpClient: HttpClientService,
  ) { }

  @Post()
  create(@Body() body: any) {
    return this.httpClient.post(
      `${process.env.USER_SERVICE_URL}/users`,
      body,
    );
  }

  @Get()
  findAll() {
    return this.httpClient.get(
      `${process.env.USER_SERVICE_URL}/users`,
    );
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return this.httpClient.get(
      `${process.env.USER_SERVICE_URL}/users/${id}`,
    );
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.httpClient.patch(
      `${process.env.USER_SERVICE_URL}/users/${id}`,
      body,
    );
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.httpClient.delete(
      `${process.env.USER_SERVICE_URL}/users/${id}`,
    );
  }
}