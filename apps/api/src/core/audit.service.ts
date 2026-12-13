import { Injectable } from '@nestjs/common';
import type { Db } from './prisma.service';
import { Context } from './context';

export interface Change {
  field: string;
  before: unknown;
  after: unknown;
}

export interface AuditEntry {
  entityType: string;
  entityId: string;
  summary: string;
  route?: string | null;
  action?: 'CREATE' | 'UPDATE' | 'DELETE' | 'ACTION';
  reason?: string | null;
  changes?: Change[];
}

/** Journal « qui a fait quoi », écrit dans la même transaction que l'action (C-A-7, R-T-2). */
@Injectable()
export class AuditService {
  async log(db: Db, e: AuditEntry, actorId: string | null = Context.maybe()?.userId ?? null, farmId: string = Context.farmId()): Promise<void> {
    await db.auditLog.create({
      data: {
        farmId,
        actorId,
        entityType: e.entityType,
        entityId: e.entityId,
        action: e.action ?? 'CREATE',
        summary: e.summary,
        route: e.route ?? null,
        reason: e.reason ?? null,
        changes: (e.changes ?? []) as never,
        requestId: Context.maybe()?.requestId ?? null,
      },
    });
  }
}

/** Colonnes d'auteur pour une création. */
export function created(): { farmId: string; createdBy: string; updatedBy: string } {
  const userId = Context.userId();
  return { farmId: Context.farmId(), createdBy: userId, updatedBy: userId };
}

/** Colonnes d'auteur pour une mise à jour (version incrémentée pour l'optimistic locking). */
export function touched(): { updatedBy: string; updatedAt: Date; version: { increment: number } } {
  return { updatedBy: Context.userId(), updatedAt: new Date(), version: { increment: 1 } };
}
