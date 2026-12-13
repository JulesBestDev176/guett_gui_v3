import { Injectable } from '@nestjs/common';
import type { ChangeRoleInput, Farm, InviteInput, Me, Member, Meta, Role, UpdateFarmInput } from '@guettgui/contracts';
import { randomBytes } from 'node:crypto';
import { loadConfig } from '../../../config';
import { AuditService, touched, type Change } from '../../../core/audit.service';
import { Clock } from '../../../core/clock';
import { Context } from '../../../core/context';
import { DomainEvents } from '../../../core/domain-events';
import { conflict, notFound, forbidden } from '../../../core/errors';
import { FarmTime } from '../../../core/farm-time.service';
import { checkVersion, MetaService } from '../../../core/meta.service';
import { PrismaService } from '../../../core/prisma.service';
import { sha256 } from './auth.service';
import { farmSettings, FarmView } from './farm-view';

export interface InvitationDto {
  id: string;
  role: Role;
  /** Le lien n'est connu qu'à la création : seul son empreinte est gardée (SEC). */
  link: string | null;
  expiresAt: string;
  usedAt: string | null;
  usedBy: { id: string; name: string } | null;
  meta: Meta;
}

@Injectable()
export class FarmService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly view: FarmView,
    private readonly meta: MetaService,
    private readonly audit: AuditService,
    private readonly events: DomainEvents,
    private readonly time: FarmTime,
    private readonly clock: Clock,
  ) {}

  async me(): Promise<Me> {
    await this.meta.load();
    const { userId, farmId, role } = Context.get();
    const [user, farm] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId! } }),
      this.prisma.farm.findUniqueOrThrow({ where: { id: farmId! } }),
    ]);
    return { user: { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, language: user.language }, farm: await this.view.farm(farm), role: role!, today: await this.time.today() };
  }

  async get(): Promise<Farm> {
    await this.meta.load();
    return this.view.farm(await this.prisma.farm.findUniqueOrThrow({ where: { id: Context.farmId() } }));
  }

  async update(input: UpdateFarmInput): Promise<Farm> {
    await this.meta.load();
    const farmId = Context.farmId();
    const today = await this.time.today();
    const updated = await this.prisma.tx(async (db) => {
      const f = await db.farm.findUniqueOrThrow({ where: { id: farmId } });
      checkVersion(f);
      const changes: Change[] = [];
      const data: Record<string, unknown> = {};
      if (input.currencyCode && input.currencyCode !== f.currencyCode) {
        const money = (await db.payment.count({ where: { farmId } })) + (await db.expense.count({ where: { farmId } }));
        if (money > 0) conflict('CURRENCY_LOCKED', 'La devise ne peut plus changer après la première vente ou dépense');
        changes.push({ field: 'currencyCode', before: f.currencyCode, after: input.currencyCode });
        data['currencyCode'] = input.currencyCode;
      }
      for (const k of ['name', 'locale', 'timezone'] as const) {
        if (input[k] && input[k] !== f[k]) {
          changes.push({ field: k, before: f[k], after: input[k] });
          data[k] = input[k];
        }
      }
      const current = farmSettings(f.settings);
      if (input.settings) {
        const next = { ...current };
        for (const [k, v] of Object.entries(input.settings)) {
          const key = k as keyof typeof current;
          if (v !== undefined && current[key] !== v) {
            changes.push({ field: `settings.${k}`, before: current[key], after: v });
            (next as Record<string, unknown>)[key] = v;
          }
        }
        data['settings'] = next;
        if (input.settings.eggLotDays && input.settings.eggLotDays !== current.eggLotDays) {
          // R-P-2b : les lots ouverts se terminent la veille du changement.
          await this.events.emit(db, 'farm.eggLotDaysChanged', { farmId, effectiveFrom: input.settingsEffectiveFrom ?? today });
        }
      }
      const row = await db.farm.update({ where: { id: farmId }, data: { ...data, ...touched() } });
      await this.audit.log(db, { entityType: 'FarmSettings', entityId: farmId, summary: 'a modifié les paramètres de l’élevage', route: '/parametres/elevage', action: 'UPDATE', changes });
      return row;
    });
    this.time.forget(farmId);
    return this.view.farm(updated);
  }

  async members(): Promise<Member[]> {
    await this.meta.load();
    const rows = await this.prisma.membership.findMany({ where: { farmId: Context.farmId() }, include: { user: true }, orderBy: { createdAt: 'asc' } });
    return rows.map((m) => this.view.member(m));
  }

  async changeRole(id: string, input: ChangeRoleInput): Promise<Member> {
    await this.meta.load();
    const farmId = Context.farmId();
    const row = await this.prisma.tx(async (db) => {
      const m = (await db.membership.findFirst({ where: { id, farmId }, include: { user: true } })) ?? notFound('Membre');
      checkVersion(m);
      if (m.userId === Context.userId()) forbidden('Vous ne pouvez pas changer votre propre rôle');
      if (m.role === 'ADMIN' && input.role !== 'ADMIN') await this.assertAnotherAdmin(db, farmId, m.id);
      const updated = await db.membership.update({ where: { id }, data: { role: input.role, ...touched() }, include: { user: true } });
      await this.audit.log(db, { entityType: 'Membership', entityId: id, summary: `a changé le rôle de ${m.user.fullName}`, route: '/parametres/membres', action: 'UPDATE', changes: [{ field: 'role', before: m.role, after: input.role }] });
      return updated;
    });
    return this.view.member(row);
  }

  /** Retire ou rend l'accès ; un accès retiré coupe aussi les sessions ouvertes (T0.15). */
  async toggle(id: string): Promise<Member> {
    await this.meta.load();
    const farmId = Context.farmId();
    const row = await this.prisma.tx(async (db) => {
      const m = (await db.membership.findFirst({ where: { id, farmId }, include: { user: true } })) ?? notFound('Membre');
      if (m.userId === Context.userId()) forbidden('Vous ne pouvez pas retirer votre propre accès');
      const disabling = m.status === 'ACTIVE';
      if (disabling && m.role === 'ADMIN') await this.assertAnotherAdmin(db, farmId, m.id);
      const updated = await db.membership.update({ where: { id }, data: { status: disabling ? 'DISABLED' : 'ACTIVE', ...touched() }, include: { user: true } });
      if (disabling) await db.refreshToken.updateMany({ where: { userId: m.userId, revokedAt: null }, data: { revokedAt: this.clock.now() } });
      await this.audit.log(db, { entityType: 'Membership', entityId: id, summary: `a ${disabling ? 'désactivé' : 'réactivé'} ${m.user.fullName}`, route: '/parametres/membres', action: 'UPDATE' });
      return updated;
    });
    return this.view.member(row);
  }

  async invitations(): Promise<InvitationDto[]> {
    await this.meta.load();
    const rows = await this.prisma.invitation.findMany({ where: { farmId: Context.farmId() }, orderBy: { createdAt: 'desc' }, take: 50 });
    return rows.map((i) => this.invitation(i, null));
  }

  async invite(input: InviteInput): Promise<InvitationDto> {
    await this.meta.load();
    const token = randomBytes(24).toString('base64url');
    const row = await this.prisma.tx(async (db) => {
      const userId = Context.userId();
      const inv = await db.invitation.create({ data: { farmId: Context.farmId(), createdBy: userId, updatedBy: userId, tokenHash: sha256(token), role: input.role, expiresAt: new Date(this.clock.now().getTime() + loadConfig().INVITATION_TTL_HOURS * 3_600_000) } });
      await this.audit.log(db, { entityType: 'Invitation', entityId: inv.id, summary: 'a créé une invitation', route: '/parametres/membres' });
      return inv;
    });
    return this.invitation(row, `${loadConfig().PUBLIC_APP_URL}/invitation/${token}`);
  }

  private invitation(i: { id: string; role: Role; expiresAt: Date; usedAt: Date | null; usedBy: string | null; createdAt: Date; createdBy: string | null; updatedAt: Date; updatedBy: string | null; version: number }, link: string | null): InvitationDto {
    return { id: i.id, role: i.role, link, expiresAt: i.expiresAt.toISOString(), usedAt: i.usedAt?.toISOString() ?? null, usedBy: i.usedBy ? this.meta.actor(i.usedBy) : null, meta: this.meta.meta(i) };
  }

  private async assertAnotherAdmin(db: Parameters<Parameters<PrismaService['tx']>[0]>[0], farmId: string, exceptId: string): Promise<void> {
    const others = await db.membership.count({ where: { farmId, role: 'ADMIN', status: 'ACTIVE', id: { not: exceptId } } });
    if (others === 0) conflict('LAST_ADMIN', 'Il faut garder au moins un administrateur');
  }
}
