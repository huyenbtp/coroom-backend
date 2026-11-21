import { Controller, Get } from '@nestjs/common';

import { HttpClientService } from './common/http/http-client.service.js';

@Controller('amenities')
export class AmenityController {
  constructor(
    private readonly httpClient: HttpClientService,
  ) { }

  // Danh mục tiện nghi - công khai
  @Get()
  findAll() {
    return this.httpClient.get(
      `${process.env.ROOM_SERVICE_URL}/amenities`,
    );
  }
}
