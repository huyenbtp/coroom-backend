import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class QueryUserDto {
  @IsOptional()
  @IsString()
  q?: string; // tìm theo tên, email, số điện thoại

  @IsOptional()
  @IsIn(['SEEKER', 'LANDLORD', 'ADMIN'])
  role?: 'SEEKER' | 'LANDLORD' | 'ADMIN';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 10;
}
