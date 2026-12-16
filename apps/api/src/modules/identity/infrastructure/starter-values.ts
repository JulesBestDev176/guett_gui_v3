/**
 * Valeurs de départ d'un nouvel élevage, par langue (C-B-9). Ce sont des données modifiables
 * par l'éleveur, pas des règles : rien ici n'est utilisé comme constante métier (ADR 0010).
 */
export const STARTER_CHANNELS: Record<string, Array<[code: string, label: string]>> = {
  fr: [['SOCIAL', 'Réseaux sociaux'], ['NEIGHBOURHOOD', 'Quartier'], ['CALL', 'Appel direct'], ['WORD_OF_MOUTH', 'Bouche-à-oreille'], ['OTHER', 'Autre']],
};

export const STARTER_AGE_BRACKETS: Record<string, Array<[code: string, label: string, minDays: number, maxDays: number | null]>> = {
  fr: [['1J', '1 jour', 0, 3], ['1S', '1 semaine', 4, 13], ['1M', '1 mois', 14, 59], ['AD', 'Adulte', 60, null]],
};

export const STARTER_FARM_SETTINGS = {
  femalesPerMaleTarget: 4,
  femalesPerMaleMax: 5,
  maleOriginPreference: 'BOTH',
  femaleOriginPreference: 'BOTH',
  dailyMortalityAlertPercent: 3,
  mortalityMinAgeDays: 30,
  defaultFertilityPercent: 80,
  defaultHatchPercent: 80,
  incubatorUtilisationPercent: 85,
} as const;
