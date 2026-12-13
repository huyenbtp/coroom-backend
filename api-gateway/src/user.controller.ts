import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { HttpClientService } from './common/http/http-client.service.js';
import { JwtGuard } from './common/jwt/jwt.guard.js';
import { RolesGuard } from './common/roles/roles.guard.js';
import { Roles } from './common/roles/roles.decorator.js';

@Controller('users')
@UseGuards(JwtGuard, RolesGuard)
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

  @Roles('ADMIN')
  @Get()
  findAll(
    @Query() query: Record<string, string>,
  ) {
    return this.httpClient.get(
      `${process.env.USER_SERVICE_URL}/users`,
      { params: query },
    );
  }

  @Get('me')
  getMyProfile(@Req() req: any) {
    const base = process.env.USER_SERVICE_URL;

    const headers = {
      'x-user-id': req.user.sub,
    };

    return this.httpClient.get(base + '/users/me', { headers });
  }

  @Roles('ADMIN')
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

  @Roles('ADMIN')
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.httpClient.delete(
      `${process.env.USER_SERVICE_URL}/users/${id}`,
    );
  }
}