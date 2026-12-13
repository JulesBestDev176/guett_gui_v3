import { formatMoney, money } from '@guettgui/domain';
import type { Db } from '../../../core/prisma.service';

/** Montant lisible dans la devise et la langue de l'élevage (ADR 0012) — pour les textes du journal. */
export async function formatFarmMoney(db: Db, farmId: string, amountMinor: number): Promise<string> {
  const farm = await db.farm.findUnique({ where: { id: farmId }, select: { currencyCode: true, locale: true } });
  if (!farm) return String(amountMinor);
  const cur = await db.currency.findUnique({ where: { code: farm.currencyCode } });
  return formatMoney(money(amountMinor, farm.currencyCode), farm.locale, {
    code: farm.currencyCode,
    minorUnits: cur?.minorUnits ?? 2,
    displaySymbol: cur?.displaySymbol ?? farm.currencyCode,
  });
}
