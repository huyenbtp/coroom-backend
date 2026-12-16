import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  Gender,
  GenderPreference,
  PetType,
  SleepSchedule,
} from '../../generated/prisma/enums.js';

export class UpdateRoommateProfileDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  budgetMin?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  budgetMax?: number;

  @IsOptional()
  @IsDateString()
  moveInDate?: string;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @IsOptional()
  @IsEnum(GenderPreference)
  genderPreference?: GenderPreference;

  @IsOptional()
  @IsBoolean()
  smoking?: boolean;

  @IsOptional()
  @IsBoolean()
  acceptsSmoking?: boolean;

  @IsOptional()
  @IsBoolean()
  petFriendly?: boolean;

  @IsOptional()
  @IsEnum(PetType)
  petType?: PetType;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  cleanlinessLevel?: number;

  @IsOptional()
  @IsBoolean()
  cooks?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  guestFrequency?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  socialLevel?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  noiseTolerance?: number;

  @IsOptional()
  @IsEnum(SleepSchedule)
  sleepSchedule?: SleepSchedule;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  provinceName?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  wardName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bio?: string;

  @IsOptional()
  @IsBoolean()
  isFinding?: boolean;
}
