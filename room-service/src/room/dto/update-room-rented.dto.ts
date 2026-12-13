import { IsBoolean } from 'class-validator';

export class UpdateRoomRentedDto {
  @IsBoolean()
  isRented: boolean;
}
