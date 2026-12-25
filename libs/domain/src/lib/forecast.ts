export type Reliability = 'HISTORY' | 'WEAK_HISTORY' | 'DEFAULT_ASSUMPTION';

export interface Forecast<T> {
  kind: 'forecast';
  value: T;
  assumptions: Record<string, number | string>;
  reliability: Reliability;
}

export function forecast<T>(
  value: T,
  assumptions: Record<string, number | string>,
  reliability: Reliability,
): Forecast<T> {
  return { kind: 'forecast', value, assumptions, reliability };
}

export function reliabilityFor(sampleSize: number, strong = 100, weak = 20): Reliability {
  if (sampleSize >= strong) return 'HISTORY';
  if (sampleSize >= weak) return 'WEAK_HISTORY';
  return 'DEFAULT_ASSUMPTION';
}

/**
 * Doc 06 §4 : durée moyenne d'occupation d'une place (jours) avec mirage.
 * D = f × jours jusqu'à la sortie + (1 − f) × jour du mirage.
 */
export function placeOccupancyDays(fertility: number, transferDay: number, candlingDay: number): number {
  return fertility * transferDay + (1 - fertility) * candlingDay;
}

export interface CapacityDiagnostic {
  throughputPerDay: number;
  usableEggsPerDay: number;
  eggsLostPerDay: number;
  /** Places qu'il faudrait en tout. */
  placesNeeded: number;
  /** Places à ajouter à celles de l'élevage (0 si elles suffisent). */
  placesMissing: number;
  chicksPerMonth: number;
  chicksPerMonthIfEnough: number;
}

/** Doc 06 §4 : débit des couveuses face à la ponte utilisable. */
export function capacityDiagnostic(input: {
  totalPlaces: number;
  utilisation: number;
  fertility: number;
  hatchRate: number;
  usableEggsPerDay: number;
  transferDay: number;
  candlingDay: number;
}): Forecast<CapacityDiagnostic> {
  const D = placeOccupancyDays(input.fertility, input.transferDay, input.candlingDay);
  const throughput = (input.totalPlaces * input.utilisation) / D;
  const used = Math.min(throughput, input.usableEggsPerDay);
  const placesNeeded = Math.ceil((input.usableEggsPerDay * D) / input.utilisation);
  return forecast(
    {
      throughputPerDay: throughput,
      usableEggsPerDay: input.usableEggsPerDay,
      eggsLostPerDay: Math.max(0, input.usableEggsPerDay - throughput),
      placesNeeded,
      placesMissing: Math.max(0, placesNeeded - input.totalPlaces),
      chicksPerMonth: Math.floor(used * 30 * input.fertility * input.hatchRate),
      chicksPerMonthIfEnough: Math.floor(input.usableEggsPerDay * 30 * input.fertility * input.hatchRate),
    },
    { D: Math.round(D * 100) / 100, fertility: input.fertility, hatchRate: input.hatchRate, utilisation: input.utilisation },
    'DEFAULT_ASSUMPTION',
  );
}
