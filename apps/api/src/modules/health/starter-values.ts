/**
 * Valeurs de départ du module santé, utilisées seulement quand l'élevage n'a pas encore les siennes
 * dans `farms.settings` (C-B-9). Ce sont des données modifiables par l'éleveur, pas des règles
 * (ADR 0010) : aucun vaccin, âge ni symptôme n'est codé ailleurs.
 */

/** Étape d'un plan de vaccination : vaccin à faire à `ageDays` jours après l'éclosion. */
export interface VaccinationStep {
  vaccine: string;
  ageDays: number;
}

/** Plan de départ (lu si `settings.vaccinationPlan` est absent). */
export const STARTER_VACCINATION_PLAN: VaccinationStep[] = [
  { vaccine: 'Newcastle', ageDays: 0 },
  { vaccine: 'Gumboro', ageDays: 14 },
];

/** Signes graves de départ (lus si `settings.severeSymptoms` est absent) : déclenchent « appeler un vétérinaire » (R-S-5). */
export const STARTER_SEVERE_SYMPTOMS: string[] = ['Mortalité brutale', 'Difficulté à respirer', 'Torticolis', 'Paralysie'];
