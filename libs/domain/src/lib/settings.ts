/** Paramètres de méthode : jamais en dur dans le code (R-T-11, ADR 0010). */
export interface EggSettings {
  /** Durée d'un lot d'œufs en jours (N). */
  eggLotDays: number;
  /** Âge maximum pour couver ou vendre à couver (jours). */
  hatchingMaxAgeDays: number;
  /** Âge à partir duquel on alerte « bientôt périmé ». */
  expiryWarningDays: number;
  /** Âge maximum pour la consommation. */
  tableEggMaxAgeDays: number;
}

export interface BreedIncubationParams {
  candlingDay: number;
  hatchStartDay: number;
  restHours: number;
  closeDay: number;
  turningStopDay: number;
}

/** Valeurs de départ proposées par l'assistant (modifiables par l'éleveur). */
export const STARTER_EGG_SETTINGS: EggSettings = {
  eggLotDays: 7,
  hatchingMaxAgeDays: 7,
  expiryWarningDays: 5,
  tableEggMaxAgeDays: 21,
};

export const STARTER_BREED_PARAMS: BreedIncubationParams = {
  candlingDay: 7,
  hatchStartDay: 21,
  restHours: 24,
  closeDay: 24,
  turningStopDay: 18,
};
