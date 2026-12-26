import { Injectable } from '@nestjs/common';
import { STARTER_EGG_SETTINGS } from '@guettgui/domain';
import { AuditService } from '../../../core/audit.service';
import { Clock } from '../../../core/clock';
import type { Db } from '../../../core/prisma.service';
import type { CountryProfile, Farm } from '../../../generated/prisma/client';
import { STARTER_AGE_BRACKETS, STARTER_CHANNELS, STARTER_FARM_SETTINGS } from '../infrastructure/starter-values';

/** Crée un élevage avec ses valeurs de départ et son premier administrateur. */
@Injectable()
export class FarmFactory {
  constructor(private readonly clock: Clock, private readonly audit: AuditService) {}

  async create(db: Db, input: { userId: string; name: string; country: CountryProfile; marketOnly?: boolean }): Promise<Farm> {
    const { userId, country } = input;
    const lang = country.defaultLanguage;
    const audit = { createdBy: userId, updatedBy: userId };
    const farm = await db.farm.create({
      data: {
        name: input.name, countryCode: country.countryCode, currencyCode: country.defaultCurrency, locale: country.defaultLocale,
        timezone: country.defaultTimezone, defaultLanguage: lang, marketOnly: input.marketOnly ?? false, ...audit,
        settings: { ...STARTER_EGG_SETTINGS, ...STARTER_FARM_SETTINGS, traySize: country.traySize },
      },
    });
    const scoped = { farmId: farm.id, ...audit };
    await db.membership.create({ data: { ...scoped, userId, role: 'ADMIN', lastSeenAt: this.clock.now() } });
    const methods = country.paymentMethods as Array<{ code: string; label: string; requiresReference: boolean }>;
    await db.paymentMethod.createMany({ data: methods.map((m, i) => ({ ...scoped, code: m.code, label: m.label, requiresReference: m.requiresReference, sort: i })) });
    await db.customerChannel.createMany({ data: (STARTER_CHANNELS[lang] ?? STARTER_CHANNELS['fr']!).map(([code, label]) => ({ ...scoped, code, label })) });
    await db.ageBracket.createMany({ data: (STARTER_AGE_BRACKETS[lang] ?? STARTER_AGE_BRACKETS['fr']!).map(([code, label, minDays, maxDays], i) => ({ ...scoped, code, label, minDays, maxDays, sort: i })) });
    await this.audit.log(db, { entityType: 'Farm', entityId: farm.id, summary: 'a créé l’élevage', route: '/parametres/elevage' }, userId, farm.id);
    return farm;
  }
}
