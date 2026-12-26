import { Injectable } from '@nestjs/common';
import type { CurrencyInfo, PlatformMember } from '@guettgui/contracts';
import { formatMoney, money } from '@guettgui/domain';
import { createHash, randomBytes } from 'node:crypto';
import { loadConfig } from '../../config';
import { Clock } from '../../core/clock';
import { Context } from '../../core/context';
import { notFound } from '../../core/errors';
import { PrismaService, type Db } from '../../core/prisma.service';
import type { CountryProfile, Farm } from '../../generated/prisma/client';
import { FarmFactory } from './application/farm-factory';
import { PhoneCodeService } from './application/phone-code.service';
import { toE164 } from './application/phone';

export interface PaymentMethodRef {
  id: string;
  code: string;
  label: string;
  active: boolean;
}

export interface PlatformFarmIdentity {
  id: string;
  name: string;
  countryCode: string;
  currencyCode: string;
  timezone: string;
  createdAt: Date;
  lastSeenAt: Date | null;
  activeMembers: number;
  owner: { name: string; phone: string | null; email: string | null } | null;
}

/** Envoyé par WhatsApp, le lien peut être ouvert le lendemain. */
const PASSWORD_LINK_TTL_MS = 24 * 3_600_000;

/** Ce que les autres modules (ventes, argent, tableau de bord) peuvent demander au module identité / élevage. */
@Injectable()
export class IdentityFacade {
  constructor(private readonly prisma: PrismaService, private readonly clock: Clock, private readonly farms: FarmFactory, private readonly codes: PhoneCodeService) {}

  /** Pays, devise et langue de l'élevage courant (ADR 0012). */
  async farmProfile(db: Db | PrismaService = this.prisma): Promise<{ countryCode: string; currencyCode: string; locale: string }> {
    const f = await db.farm.findUniqueOrThrow({ where: { id: Context.farmId() }, select: { countryCode: true, currencyCode: true, locale: true } });
    return f;
  }

  /** Numéro saisi → E.164 selon le pays de l'élevage ; null si invalide. */
  async normalizePhone(raw: string, db: Db | PrismaService = this.prisma): Promise<string | null> {
    return toE164(raw, (await this.farmProfile(db)).countryCode);
  }

  /** Montant lisible dans la devise et la langue de l'élevage (textes du journal). */
  async formatMoney(amountMinor: number, db: Db | PrismaService = this.prisma): Promise<string> {
    const f = await this.farmProfile(db);
    const cur = await db.currency.findUnique({ where: { code: f.currencyCode } });
    return formatMoney(money(amountMinor, f.currencyCode), f.locale, { code: f.currencyCode, minorUnits: cur?.minorUnits ?? 2, displaySymbol: cur?.displaySymbol ?? f.currencyCode });
  }

  /** Moyens de paiement de l'élevage, dans l'ordre d'affichage. */
  async paymentMethods(db: Db | PrismaService = this.prisma): Promise<PaymentMethodRef[]> {
    const rows = await db.paymentMethod.findMany({ where: { farmId: Context.farmId() }, orderBy: { sort: 'asc' } });
    return rows.map((p) => ({ id: p.id, code: p.code, label: p.label, active: p.active }));
  }

  /** Libellés des canaux d'arrivée des clients par id. */
  async channelLabels(db: Db | PrismaService = this.prisma): Promise<Map<string, string>> {
    const rows = await db.customerChannel.findMany({ where: { farmId: Context.farmId() }, select: { id: true, label: true } });
    return new Map(rows.map((c) => [c.id, c.label]));
  }

  /** Utilisateurs membres de l'élevage, dans l'ordre d'arrivée. */
  async memberUserIds(): Promise<string[]> {
    const rows = await this.prisma.membership.findMany({ where: { farmId: Context.farmId() }, orderBy: { createdAt: 'asc' }, select: { userId: true } });
    return rows.map((m) => m.userId);
  }

  // ---- Boutique en ligne (ADR 0015) ----

  country(countryCode: string): Promise<CountryProfile> {
    return this.prisma.countryProfile.findUniqueOrThrow({ where: { countryCode } });
  }

  /** Les comptes ouverts avec un téléphone demandent-ils un code WhatsApp ? */
  get phoneCodes(): boolean {
    return this.codes.enabled;
  }

  phoneIn(countryCode: string, raw: string): string | null {
    return toE164(raw, countryCode);
  }

  user(userId: string, db: Db | PrismaService = this.prisma): Promise<{ id: string; fullName: string; phone: string | null; email: string | null }> {
    return db.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, fullName: true, phone: true, email: true } });
  }

  async renameUser(db: Db, userId: string, fullName: string): Promise<void> {
    await db.user.update({ where: { id: userId }, data: { fullName } });
  }

  /** Élevage ouvert pour la boutique seule : pas d'essai tant que l'application n'est pas utilisée (R-BT-2). */
  createMarketFarm(db: Db, input: { userId: string; name: string; country: CountryProfile }): Promise<Farm> {
    return this.farms.create(db, { ...input, marketOnly: true });
  }

  farm(id: string, db: Db | PrismaService = this.prisma): Promise<{ id: string; name: string; countryCode: string; marketOnly: boolean }> {
    return db.farm.findUniqueOrThrow({ where: { id }, select: { id: true, name: true, countryCode: true, marketOnly: true } });
  }

  // ---- Plateforme (ADR 0014) : identité des élevages, jamais leurs données métier. ----

  /** Tous les élevages avec leur premier administrateur et le nombre de comptes actifs. */
  async platformFarms(farmId?: string): Promise<PlatformFarmIdentity[]> {
    const rows = await this.prisma.farm.findMany({
      // Un élevage de boutique seule n'a pas d'abonnement (R-BT-2).
      where: { ...(farmId ? { id: farmId } : {}), marketOnly: false },
      select: {
        id: true, name: true, countryCode: true, currencyCode: true, timezone: true, createdAt: true,
        memberships: { select: { role: true, status: true, lastSeenAt: true, user: { select: { fullName: true, phone: true, email: true } } }, orderBy: { createdAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(({ memberships, ...farm }) => {
      const active = memberships.filter((m) => m.status === 'ACTIVE');
      const owner = active.find((m) => m.role === 'ADMIN')?.user ?? null;
      const seen = memberships.map((m) => m.lastSeenAt).filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
      return { ...farm, activeMembers: active.length, lastSeenAt: seen, owner: owner && { name: owner.fullName, phone: owner.phone, email: owner.email } };
    });
  }

  async platformMembers(farmId: string): Promise<PlatformMember[]> {
    const rows = await this.prisma.membership.findMany({ where: { farmId }, include: { user: true }, orderBy: { createdAt: 'asc' } });
    return rows.map((m) => ({ userId: m.userId, fullName: m.user.fullName, phone: m.user.phone, email: m.user.email, role: m.role, status: m.status, lastSeenAt: m.lastSeenAt?.toISOString() ?? null }));
  }

  /** Comptes actifs d'un élevage, à lire après le verrou des places. */
  activeMembers(db: Db, farmId: string): Promise<number> {
    return db.membership.count({ where: { farmId, status: 'ACTIVE' } });
  }

  async userNames(ids: string[]): Promise<Map<string, string>> {
    const rows = await this.prisma.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, fullName: true } });
    return new Map(rows.map((u) => [u.id, u.fullName]));
  }

  async currencies(): Promise<CurrencyInfo[]> {
    return this.prisma.currency.findMany({ orderBy: { code: 'asc' } });
  }

  /** Moyens de paiement du profil pays (l'abonnement n'utilise pas ceux que l'éleveur a personnalisés). */
  async countryPaymentMethods(countryCode: string): Promise<Array<{ code: string; label: string; requiresReference: boolean }>> {
    const c = await this.prisma.countryProfile.findUnique({ where: { countryCode }, select: { paymentMethods: true } });
    return (c?.paymentMethods ?? []) as Array<{ code: string; label: string; requiresReference: boolean }>;
  }

  /** Lien de nouveau mot de passe pour un membre actif, à usage unique ; les liens précédents cessent de marcher. */
  async createPasswordLink(db: Db, farmId: string, userId: string): Promise<{ link: string; expiresAt: Date; fullName: string }> {
    const member = await db.membership.findFirst({ where: { farmId, userId, status: 'ACTIVE' }, select: { user: { select: { fullName: true } } } });
    if (!member) notFound('Membre');
    const now = this.clock.now();
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now.getTime() + PASSWORD_LINK_TTL_MS);
    await db.passwordReset.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
    await db.passwordReset.create({ data: { userId, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt } });
    const link = new URL('/reinitialiser-mot-de-passe', loadConfig().PUBLIC_APP_URL);
    link.searchParams.set('token', token);
    return { link: link.toString(), expiresAt, fullName: member.user.fullName };
  }
}
