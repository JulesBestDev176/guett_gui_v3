import { Injectable } from '@nestjs/common';
import { formatMoney, money } from '@guettgui/domain';
import { Context } from '../../core/context';
import { PrismaService, type Db } from '../../core/prisma.service';
import { toE164 } from './application/phone';

export interface PaymentMethodRef {
  id: string;
  code: string;
  label: string;
  active: boolean;
}

/** Ce que les autres modules (ventes, argent, tableau de bord) peuvent demander au module identité / élevage. */
@Injectable()
export class IdentityFacade {
  constructor(private readonly prisma: PrismaService) {}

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
}
