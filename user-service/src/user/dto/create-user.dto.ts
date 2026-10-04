import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class CreateUserDto {
  @IsEmail()
  email: string;

  @IsString()
  password_hash: string;

  @IsString()
  @MaxLength(100)
  full_name?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(['SEEKER', 'LANDLORD', 'ADMIN'])
  role: 'SEEKER' | 'LANDLORD' | 'ADMIN';

  @IsOptional()
  @IsString()
  avatar_url?: string;
}