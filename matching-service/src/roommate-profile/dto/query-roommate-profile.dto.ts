import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import {
  Gender,
  GenderPreference,
  PetType,
  SleepSchedule,
} from '../../generated/prisma/enums.js';

const toBoolean = ({ value }: { value: unknown }) => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
};

export class QueryRoommateProfileDto {
  @IsOptional()
  @IsString()
  provinceName?: string;

  @IsOptional()
  @IsString()
  wardName?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  budgetMin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  budgetMax?: number;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @IsOptional()
  @IsEnum(GenderPreference)
  genderPreference?: GenderPreference;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  smoking?: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  acceptsSmoking?: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  petFriendly?: boolean;

  @IsOptional()
  @IsEnum(PetType)
  petType?: PetType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  cleanlinessLevel?: number;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  cooks?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  guestFrequency?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  socialLevel?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  noiseTolerance?: number;

  @IsOptional()
  @IsEnum(SleepSchedule)
  sleepSchedule?: SleepSchedule;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isFinding?: boolean;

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
}
