import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

import {
  RoomApprovalStatus,
  RoomStatus,
} from '../../generated/prisma/client.js';

export enum RoomSortBy {
  RELEVANCE = 'relevance',
  NEWEST = 'newest',
  OLDEST = 'oldest',
  PRICE_ASC = 'price_asc',
  PRICE_DESC = 'price_desc',
}

// Query string luôn là chuỗi: 'true' -> true, 'false' -> false.
// Giá trị khác được giữ nguyên để @IsBoolean báo lỗi 400.
const toBoolean = ({ value }: { value: unknown }) => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
};

// 'id1,id2' -> ['id1', 'id2']
const toStringArray = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;

  return value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
};

export class QueryRoomDto {
  // Tìm kiếm theo từ khóa (tiêu đề, địa chỉ)
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  q?: string;

  @IsOptional()
  @IsUUID('all')
  landlordId?: string;

  @IsOptional()
  @IsIn(['BOARDING_HOUSE', 'APARTMENT', 'DORMITORY', 'WHOLE_HOUSE'])
  type?: 'BOARDING_HOUSE' | 'APARTMENT' | 'DORMITORY' | 'WHOLE_HOUSE';

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  district?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minArea?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxArea?: number;

  // Cần chỗ cho N người: lọc các phòng có maxOccupants >= N
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  occupants?: number;

  // Chỉ lọc khi được truyền lên
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  allowSmoking?: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  allowPets?: boolean;

  // Dạng 'id1,id2'. Phòng phải có TẤT CẢ tiện nghi được chọn
  @IsOptional()
  @Transform(toStringArray)
  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  amenityIds?: string[];

  @IsOptional()
  @IsEnum(RoomApprovalStatus)
  approvalStatus?: RoomApprovalStatus;

  @IsOptional()
  @IsEnum(RoomStatus)
  status?: RoomStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit = 10;

  @IsOptional()
  @IsEnum(RoomSortBy)
  sort: RoomSortBy = RoomSortBy.RELEVANCE;

}