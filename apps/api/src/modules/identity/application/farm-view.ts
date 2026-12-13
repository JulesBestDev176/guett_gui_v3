import { Injectable } from '@nestjs/common';
import type { Farm, FarmSettings, Member } from '@guettgui/contracts';
import { STARTER_EGG_SETTINGS } from '@guettgui/domain';
import { MetaService } from '../../../core/meta.service';
import { PrismaService } from '../../../core/prisma.service';
import type { Farm as FarmRow, Membership, User } from '../../../generated/prisma/client';
import { STARTER_FARM_SETTINGS } from '../infrastructure/starter-values';

/** Paramètres complets : les valeurs absentes viennent des valeurs de départ (jamais de constante métier). */
export function farmSettings(raw: unknown): FarmSettings {
  return { ...STARTER_EGG_SETTINGS, ...STARTER_FARM_SETTINGS, traySize: 30, ...(raw as Partial<FarmSettings>) } as FarmSettings;
}

@Injectable()
export class FarmView {
  constructor(private readonly prisma: PrismaService, private readonly meta: MetaService) {}

  async farm(f: FarmRow): Promise<Farm> {
    const [currency, payments, expenses] = await Promise.all([
      this.prisma.currency.findUnique({ where: { code: f.currencyCode } }),
      this.prisma.payment.count({ where: { farmId: f.id } }),
      this.prisma.expense.count({ where: { farmId: f.id } }),
    ]);
    return {
      id: f.id,
      name: f.name,
      countryCode: f.countryCode,
      currency: { code: f.currencyCode, minorUnits: currency?.minorUnits ?? 2, displaySymbol: currency?.displaySymbol ?? f.currencyCode },
      locale: f.locale,
      timezone: f.timezone,
      defaultLanguage: f.defaultLanguage,
      currencyLocked: payments + expenses > 0,
      settings: farmSettings(f.settings),
      meta: this.meta.meta(f),
    };
  }

  member(m: Membership & { user: User }): Member {
    return { id: m.id, userId: m.userId, fullName: m.user.fullName, phone: m.user.phone, email: m.user.email, role: m.role, status: m.status, lastSeenAt: m.lastSeenAt?.toISOString() ?? null, meta: this.meta.meta(m) };
  }
}
