import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsPhoneNumber, IsString, MaxLength } from "class-validator";

export class CreateUserDto {
  @IsEmail()
  email: string;

  @IsString()
  passwordHash: string;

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