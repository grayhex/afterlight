import { ApiProperty } from '@nestjs/swagger';
import { Decision, VerificationState } from '@prisma/client';

export class EventSummaryDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: VerificationState }) state!: VerificationState;
  @ApiProperty() confirmsCount!: number;
  @ApiProperty() deniesCount!: number;
  @ApiProperty() quorumRequired!: number;
  @ApiProperty() graceHours!: number;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({ type: Date, nullable: true }) graceUntil!: Date | null;
  @ApiProperty({ type: Date, nullable: true }) disputedUntil!: Date | null;
}

export class AssignmentDto {
  @ApiProperty() vaultId!: string;
  @ApiProperty({ type: String, nullable: true }) ownerName!: string | null;
  @ApiProperty() quorum!: number;
  @ApiProperty() graceHours!: number;
  @ApiProperty() eligibleAt!: Date;
  @ApiProperty({ enum: Decision, nullable: true }) myVote!: Decision | null;
  @ApiProperty({ type: EventSummaryDto, nullable: true }) event!: EventSummaryDto | null;
}
