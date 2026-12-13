import { IsEnum } from 'class-validator';

export enum LandlordRoomStatus {
  ACTIVE = 'ACTIVE',
  HIDDEN = 'HIDDEN',
}

export class UpdateRoomStatusDto {
  @IsEnum(LandlordRoomStatus)
  status: LandlordRoomStatus;
}