import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';

import { AmenityService } from './amenity.service.js';

@Controller('amenities')
export class AmenityController {
  constructor(private readonly amenityService: AmenityService) { }

  @Post()
  create(@Body() dto: any) {
    return this.amenityService.create(dto);
  }
  @Get()
  findAll() {
    return this.amenityService.findAll();
  }
}
