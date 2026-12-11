import { AssignmentDto } from './dto/summary.dto.js';
import { verifierEligibleAt } from '../events/eligibility.js';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { OrchestratorService } from '../orchestrator/orchestrator.service.js';
import { VaultAccessService } from '../vault-access/vault-access.service.js';

/**
 * Тонкий слой над оркестратором: ни запуск, ни голосование не реализованы здесь отдельно,
 * поэтому второго пути с другими проверками нет.
 */
@Injectable()
export class VerificationEventsService {
  constructor(
    private prisma: PrismaService,
    private orchestrator: OrchestratorService,
    private access: VaultAccessService,
  ) {}

  /** Only my active assignments. Never expose vault content, names of other voters or their votes. */
  async assignments(userId: string): Promise<AssignmentDto[]> {
    const vaults = await this.prisma.vault.findMany({
      where: { roles: { some: { userId, status: 'Active', role: 'Verifier' } } },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true, createdAt: true, quorumThreshold: true, heartbeatTimeoutDays: true, graceHours: true,
        user: { select: { name: true, lastLoginAt: true } },
        heartbeat: { select: { lastPingAt: true } },
        events: {
          where: { verifierIds: { has: userId } },
          orderBy: { createdAt: 'desc' }, take: 1,
          select: {
            id: true, state: true, confirmsCount: true, deniesCount: true, quorumRequired: true,
            graceHours: true, createdAt: true, graceUntil: true, disputedUntil: true,
            decisions: { where: { userId }, select: { decision: true } },
          },
        },
      },
    });
    return vaults.map((vault) => {
      const latest = vault.events[0];
      const { decisions, ...event } = latest ?? {};
      return {
        vaultId: vault.id, ownerName: vault.user.name, quorum: vault.quorumThreshold,
        graceHours: vault.graceHours,
        eligibleAt: verifierEligibleAt(vault, vault.heartbeat?.lastPingAt, vault.user.lastLoginAt),
        event: latest ? event : null, myVote: decisions?.[0]?.decision ?? null,
      };
    });
  }

  /** asRole='verifier' — только события сейфов, где вызывающий активный верификатор (для кабинета верификатора). */
  async list(userId: string, vaultId?: string, asRole?: string) {
    if (asRole !== undefined && asRole !== 'verifier') {
      throw new BadRequestException('as must be "verifier"');
    }
    let vaultIds: string[];
    if (asRole === 'verifier') {
      const mine = await this.access.verifierVaultIds(userId);
      vaultIds = vaultId ? mine.filter((id) => id === vaultId) : mine;
    } else if (vaultId) {
      await this.access.assertCanReadEvents(userId, vaultId);
      vaultIds = [vaultId];
    } else {
      vaultIds = await this.access.readableVaultIds(userId);
    }
    if (vaultIds.length === 0) return [];
    return this.prisma.verificationEvent.findMany({
      where: { vaultId: { in: vaultIds } },
      orderBy: { createdAt: 'desc' },
    });
  }

  start(userId: string, vaultId: string) {
    return this.orchestrator.start(userId, vaultId);
  }

  /** Отмена владельцем по id события (тот же путь, что /orchestration/cancel). */
  async cancel(userId: string, id: string) {
    const event = await this.prisma.verificationEvent.findUnique({ where: { id }, select: { vaultId: true } });
    if (!event) throw new NotFoundException('Event not found');
    return this.orchestrator.cancel(userId, event.vaultId, id);
  }

  async get(userId: string, id: string) {
    const event = await this.prisma.verificationEvent.findUnique({ where: { id } });
    if (!event) throw new NotFoundException('Event not found');
    await this.access.assertCanReadEvents(userId, event.vaultId);
    return event;
  }

  /** Возвращает обновлённое событие (id, state, confirmsCount, deniesCount), как и раньше, — клиент заменяет им элемент списка. */
  async decide(userId: string, eventId: string, decision: 'Confirm' | 'Deny', signature?: string) {
    await this.orchestrator.decideOnEvent(userId, eventId, decision, signature);
    const updated = await this.prisma.verificationEvent.findUnique({ where: { id: eventId } });
    if (!updated) throw new NotFoundException('Event not found');
    return updated;
  }
}
