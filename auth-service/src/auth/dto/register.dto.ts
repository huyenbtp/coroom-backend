import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsPhoneNumber,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'Password must not be empty' })
  @MinLength(6, { message: 'Password must be at least 6 characters long' })
  password: string;

  @IsString()
  @IsNotEmpty({ message: 'Full name must not be empty' })
  @MaxLength(100)
  fullName: string;

  @IsOptional()
  @IsString()
  @IsPhoneNumber('VN', { message: 'Phone number must be valid' })
  phone?: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(['SEEKER', 'LANDLORD'])
  role: 'SEEKER' | 'LANDLORD';
}