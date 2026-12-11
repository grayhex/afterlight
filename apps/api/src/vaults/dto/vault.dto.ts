import { ApiProperty } from '@nestjs/swagger';
import { VaultStatus } from '@prisma/client';

export class VaultDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ enum: VaultStatus }) status!: VaultStatus;
  @ApiProperty() quorumThreshold!: number;
  @ApiProperty() maxVerifiers!: number;
  @ApiProperty() heartbeatTimeoutDays!: number;
  @ApiProperty() graceHours!: number;
  @ApiProperty({ type: String, nullable: true }) mkWrapped!: string | null;
}
