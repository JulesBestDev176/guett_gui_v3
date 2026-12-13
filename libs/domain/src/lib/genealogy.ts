/** Génération : G0 = acheté ; né ici = max(génération des parents probables) + 1. */
export function generationOf(origin: 'PURCHASED' | 'BORN_ON_FARM' | 'INITIAL_IMPORT', parentGenerations: readonly number[]): number {
  if (origin !== 'BORN_ON_FARM') return 0;
  return parentGenerations.length === 0 ? 1 : Math.max(...parentGenerations) + 1;
}

export interface RatioCheck {
  males: number;
  females: number;
  femalesPerMale: number | null;
  noMale: boolean;
  overTarget: boolean;
}

/** R-C-6 : ratio femelles / mâle comparé à la cible. */
export function ratioCheck(males: number, females: number, targetFemalesPerMale: number): RatioCheck {
  const fpm = males > 0 ? females / males : null;
  return {
    males,
    females,
    femalesPerMale: fpm,
    noMale: males === 0 && females > 0,
    overTarget: fpm !== null && fpm > targetFemalesPerMale,
  };
}

/** R-C-7 : un mâle placé avec ses filles probables ou sœurs ⇒ risque. */
export function inbreedingRisk(maleId: string, femaleProbableSires: ReadonlyMap<string, readonly string[]>): string[] {
  const risky: string[] = [];
  femaleProbableSires.forEach((sires, femaleId) => {
    if (sires.includes(maleId)) risky.push(femaleId);
  });
  return risky;
}
