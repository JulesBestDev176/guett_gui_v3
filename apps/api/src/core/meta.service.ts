import { Injectable } from '@nestjs/common';
import type { ActorRef, Meta } from '@guettgui/contracts';
import { Context } from './context';
import { DomainError } from './errors';
import { PrismaService } from './prisma.service';

export interface Audited {
  createdAt: Date;
  createdBy: string | null;
  updatedAt: Date;
  updatedBy: string | null;
  version: number;
}

/** Blocs `meta` et acteurs : noms résolus une fois par requête, sans N+1 (ADR 0011, C-A-10). */
@Injectable()
export class MetaService {
  constructor(private readonly prisma: PrismaService) {}

  /** À appeler (await) avant de construire des DTO dans une requête. */
  async load(): Promise<void> {
    const ctx = Context.get();
    if (ctx.actors || !ctx.farmId) return;
    const members = await this.prisma.membership.findMany({ where: { farmId: ctx.farmId }, select: { userId: true, user: { select: { fullName: true } } } });
    ctx.actors = new Map(members.map((m) => [m.userId, m.user.fullName]));
  }

  /** Invalide le cache (après une adhésion ou un changement de nom). */
  reset(): void {
    const ctx = Context.maybe();
    if (ctx) ctx.actors = undefined;
  }

  actor(id: string | null | undefined): ActorRef {
    if (!id) return { id: 'system', name: 'Système' };
    const full = Context.maybe()?.actors?.get(id);
    if (!full) return { id, name: 'Ancien membre' };
    return { id, name: full.split(' ')[0] ?? full };
  }

  fullName(id: string | null | undefined): string {
    return (id && Context.maybe()?.actors?.get(id)) || '—';
  }

  meta(r: Audited): Meta {
    return { createdAt: r.createdAt.toISOString(), createdBy: this.actor(r.createdBy), updatedAt: r.updatedAt.toISOString(), updatedBy: this.actor(r.updatedBy), version: r.version };
  }
}

/** Vérifie If-Match (R-T-5) : une fiche modifiée entre-temps n'est pas écrasée. */
export function checkVersion(row: { version: number }): void {
  const expected = Context.maybe()?.ifMatch;
  if (expected != null && expected !== row.version) {
    throw new DomainError(412, 'VERSION_CONFLICT', 'Quelqu’un a modifié cette fiche entre-temps');
  }
}
