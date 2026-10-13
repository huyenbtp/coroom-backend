import { IsEnum } from 'class-validator';

export enum LandlordRoomStatus {
  RENTED = 'RENTED',
  HIDDEN = 'HIDDEN',
}

export class UpdateRoomStatusDto {
  @IsEnum(LandlordRoomStatus)
  status: LandlordRoomStatus;
}