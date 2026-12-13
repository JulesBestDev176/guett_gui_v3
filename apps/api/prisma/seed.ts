/**
 * Données de référence (C-B-9) : devises et profils pays. Idempotent (upsert).
 * Lancer : npx prisma db seed   (depuis apps/api)
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env['DATABASE_URL']! }) });

const CURRENCIES = [
  { code: 'XOF', minorUnits: 0, displaySymbol: 'FCFA' },
  { code: 'XAF', minorUnits: 0, displaySymbol: 'FCFA' },
  { code: 'GNF', minorUnits: 0, displaySymbol: 'GNF' },
  { code: 'EUR', minorUnits: 2, displaySymbol: '€' },
  { code: 'USD', minorUnits: 2, displaySymbol: '$' },
];

type Pm = { code: string; label: string; requiresReference: boolean };
const pm = (code: string, label: string, requiresReference: boolean): Pm => ({ code, label, requiresReference });
const WEST_AFRICA_XOF = [pm('CASH', 'Espèces', false), pm('WAVE', 'Wave', true), pm('ORANGE_MONEY', 'Orange Money', true), pm('BANK_TRANSFER', 'Virement', true), pm('OTHER', 'Autre', false)];

const COUNTRIES = [
  { countryCode: 'SN', name: 'Sénégal', defaultCurrency: 'XOF', defaultLocale: 'fr-SN', defaultTimezone: 'Africa/Dakar', phoneExample: '77 123 45 67', paymentMethods: [pm('CASH', 'Espèces', false), pm('WAVE', 'Wave', true), pm('ORANGE_MONEY', 'Orange Money', true), pm('FREE_MONEY', 'Free Money', true), pm('BANK_TRANSFER', 'Virement', true), pm('OTHER', 'Autre', false)] },
  { countryCode: 'CI', name: 'Côte d’Ivoire', defaultCurrency: 'XOF', defaultLocale: 'fr-CI', defaultTimezone: 'Africa/Abidjan', phoneExample: '07 12 34 56 78', paymentMethods: [pm('CASH', 'Espèces', false), pm('WAVE', 'Wave', true), pm('ORANGE_MONEY', 'Orange Money', true), pm('MTN_MOMO', 'MTN MoMo', true), pm('MOOV_MONEY', 'Moov Money', true), pm('OTHER', 'Autre', false)] },
  { countryCode: 'ML', name: 'Mali', defaultCurrency: 'XOF', defaultLocale: 'fr-ML', defaultTimezone: 'Africa/Bamako', phoneExample: '65 01 23 45', paymentMethods: WEST_AFRICA_XOF },
  { countryCode: 'BF', name: 'Burkina Faso', defaultCurrency: 'XOF', defaultLocale: 'fr-BF', defaultTimezone: 'Africa/Ouagadougou', phoneExample: '70 12 34 56', paymentMethods: WEST_AFRICA_XOF },
  { countryCode: 'GN', name: 'Guinée', defaultCurrency: 'GNF', defaultLocale: 'fr-GN', defaultTimezone: 'Africa/Conakry', phoneExample: '621 23 45 67', paymentMethods: [pm('CASH', 'Espèces', false), pm('ORANGE_MONEY', 'Orange Money', true), pm('MTN_MOMO', 'MTN MoMo', true), pm('OTHER', 'Autre', false)] },
  { countryCode: 'CM', name: 'Cameroun', defaultCurrency: 'XAF', defaultLocale: 'fr-CM', defaultTimezone: 'Africa/Douala', phoneExample: '6 71 23 45 67', paymentMethods: [pm('CASH', 'Espèces', false), pm('ORANGE_MONEY', 'Orange Money', true), pm('MTN_MOMO', 'MTN MoMo', true), pm('OTHER', 'Autre', false)] },
  { countryCode: 'FR', name: 'France', defaultCurrency: 'EUR', defaultLocale: 'fr-FR', defaultTimezone: 'Europe/Paris', phoneExample: '06 12 34 56 78', paymentMethods: [pm('CASH', 'Espèces', false), pm('CARD', 'Carte', false), pm('BANK_TRANSFER', 'Virement', true)] },
];

async function main(): Promise<void> {
  for (const c of CURRENCIES) await prisma.currency.upsert({ where: { code: c.code }, create: c, update: c });
  for (const c of COUNTRIES) {
    const data = { ...c, defaultLanguage: 'fr', traySize: 30 };
    await prisma.countryProfile.upsert({ where: { countryCode: c.countryCode }, create: data, update: data });
  }
  console.log(`Référence : ${CURRENCIES.length} devises, ${COUNTRIES.length} pays.`);
}

main().finally(() => prisma.$disconnect());
