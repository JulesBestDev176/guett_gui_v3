import type { CountryProfile } from '@guettgui/contracts';

/** Données de référence du mode démo (équivalent du seed de l'API) : pays, devises, moyens de paiement. */
const CURRENCIES: Record<string, { minorUnits: number; displaySymbol: string }> = {
  XOF: { minorUnits: 0, displaySymbol: 'FCFA' },
  XAF: { minorUnits: 0, displaySymbol: 'FCFA' },
  EUR: { minorUnits: 2, displaySymbol: '€' },
  USD: { minorUnits: 2, displaySymbol: '$' },
  GNF: { minorUnits: 0, displaySymbol: 'GNF' },
};

export function currencyInfo(code: string) {
  const c = CURRENCIES[code] ?? { minorUnits: 2, displaySymbol: code };
  return { code, ...c };
}

export const COUNTRIES: CountryProfile[] = [
  { countryCode: 'SN', name: 'Sénégal', currency: currencyInfo('XOF'), locale: 'fr-SN', timezone: 'Africa/Dakar', language: 'fr', phoneExample: '77 123 45 67' },
  { countryCode: 'CI', name: 'Côte d’Ivoire', currency: currencyInfo('XOF'), locale: 'fr-CI', timezone: 'Africa/Abidjan', language: 'fr', phoneExample: '07 12 34 56 78' },
  { countryCode: 'ML', name: 'Mali', currency: currencyInfo('XOF'), locale: 'fr-ML', timezone: 'Africa/Bamako', language: 'fr', phoneExample: '65 01 23 45' },
  { countryCode: 'BF', name: 'Burkina Faso', currency: currencyInfo('XOF'), locale: 'fr-BF', timezone: 'Africa/Ouagadougou', language: 'fr', phoneExample: '70 12 34 56' },
  { countryCode: 'GN', name: 'Guinée', currency: currencyInfo('GNF'), locale: 'fr-GN', timezone: 'Africa/Conakry', language: 'fr', phoneExample: '621 23 45 67' },
  { countryCode: 'CM', name: 'Cameroun', currency: currencyInfo('XAF'), locale: 'fr-CM', timezone: 'Africa/Douala', language: 'fr', phoneExample: '6 71 23 45 67' },
  { countryCode: 'FR', name: 'France', currency: currencyInfo('EUR'), locale: 'fr-FR', timezone: 'Europe/Paris', language: 'fr', phoneExample: '06 12 34 56 78' },
];

export const PAYMENTS_BY_COUNTRY: Record<string, Array<[string, string, boolean]>> = {
  SN: [['CASH', 'Espèces', false], ['WAVE', 'Wave', true], ['ORANGE_MONEY', 'Orange Money', true], ['FREE_MONEY', 'Free Money', true], ['BANK_TRANSFER', 'Virement', true], ['OTHER', 'Autre', false]],
  CI: [['CASH', 'Espèces', false], ['WAVE', 'Wave', true], ['ORANGE_MONEY', 'Orange Money', true], ['MTN_MOMO', 'MTN MoMo', true], ['MOOV_MONEY', 'Moov Money', true]],
  FR: [['CASH', 'Espèces', false], ['CARD', 'Carte', false], ['BANK_TRANSFER', 'Virement', true]],
};


/** Paramètres de départ d'un élevage (mêmes valeurs que l'API, `identity/infrastructure/starter-values.ts`). */
export const STARTER_FARM_EXTRA = {
  dailyMortalityAlertPercent: 3,
  mortalityMinAgeDays: 30,
  defaultFertilityPercent: 80,
  defaultHatchPercent: 80,
  incubatorUtilisationPercent: 85,
} as const;
