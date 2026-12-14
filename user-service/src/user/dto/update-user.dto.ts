import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsPhoneNumber, IsString, MaxLength } from "class-validator";

export class UpdateUserDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  passwordHash?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Full name must not be empty' })
  @MaxLength(100)
  fullName?: string;

  @IsOptional()
  @IsString()
  @IsPhoneNumber('VN', { message: 'Phone number must be valid' })
  phone?: string;

  @IsOptional()
  @IsString()
  @IsIn(['SEEKER', 'LANDLORD'])
  role?: 'SEEKER' | 'LANDLORD';

  @IsOptional()
  @IsString()
  avatarUrl?: string;
}