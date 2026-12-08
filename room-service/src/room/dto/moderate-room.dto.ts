import {
  IsEnum,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

import { ModerationStatus } from '../../generated/prisma/client.js';

export class ModerateRoomDto {
  @IsEnum(ModerationStatus)
  status: ModerationStatus;

  @ValidateIf((o: ModerateRoomDto) => o.status === ModerationStatus.REJECTED)
  @IsString()
  @IsNotEmpty({ message: 'Rejection reason is required when rejecting a room' })
  @MaxLength(1000)
  reason?: string;
}
