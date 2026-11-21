import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateRoomDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(['BOARDING_HOUSE', 'APARTMENT', 'DORMITORY', 'WHOLE_HOUSE'])
  type: 'BOARDING_HOUSE' | 'APARTMENT' | 'DORMITORY' | 'WHOLE_HOUSE';

  @IsOptional()
  @IsString()
  description?: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price: number;

  @IsNumber()
  @Min(0)
  area: number;

  @IsString()
  @IsNotEmpty()
  address: string;

  @IsOptional()
  @IsString()
  ward?: string;

  @IsOptional()
  @IsString()
  district?: string;

  @IsString()
  @IsNotEmpty()
  city: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  // Số người tối đa được ở trong phòng (mặc định 1 ở DB)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  maxOccupants?: number;

  @IsOptional()
  @IsBoolean()
  allowSmoking?: boolean;

  @IsOptional()
  @IsBoolean()
  allowPets?: boolean;

  // Danh sách id tiện nghi của phòng.
  // undefined: không đổi (khi update); []: xóa hết tiện nghi
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  amenityIds?: string[];
}
