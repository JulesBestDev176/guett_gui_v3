import { capacityDiagnostic, reliabilityFor } from './forecast';
import { generationOf, inbreedingRisk, ratioCheck } from './genealogy';

describe('forecast', () => {
  it('doc 06 exemple chiffré couveuse 56 places', () => {
    const d = capacityDiagnostic({ totalPlaces: 56, utilisation: 0.9, fertility: 0.8, hatchRate: 0.8, usableEggsPerDay: 4.75, transferDay: 23, candlingDay: 7 });
    expect(d.kind).toBe('forecast');
    expect(d.value.throughputPerDay).toBeCloseTo(2.52, 1);
    expect(d.value.placesNeeded).toBeGreaterThanOrEqual(100);
    expect(d.value.placesNeeded).toBeLessThanOrEqual(106);
  });
  it('places manquantes = places nécessaires − places de l’élevage, jamais négatif', () => {
    const base = { utilisation: 0.9, fertility: 0.8, hatchRate: 0.8, transferDay: 23, candlingDay: 7 };
    const short = capacityDiagnostic({ ...base, totalPlaces: 56, usableEggsPerDay: 4.75 }).value;
    expect(short.placesMissing).toBe(short.placesNeeded - 56);
    expect(capacityDiagnostic({ ...base, totalPlaces: 500, usableEggsPerDay: 4.75 }).value.placesMissing).toBe(0);
  });
  it('fiabilité selon l’historique', () => {
    expect(reliabilityFor(5)).toBe('DEFAULT_ASSUMPTION');
    expect(reliabilityFor(50)).toBe('WEAK_HISTORY');
    expect(reliabilityFor(500)).toBe('HISTORY');
  });
});

describe('genealogy', () => {
  it('R-C-2 génération', () => {
    expect(generationOf('PURCHASED', [])).toBe(0);
    expect(generationOf('BORN_ON_FARM', [0, 1])).toBe(2);
  });
  it('R-C-6 ratio et alerte sans mâle', () => {
    expect(ratioCheck(0, 4, 4).noMale).toBe(true);
    expect(ratioCheck(1, 5, 4).overTarget).toBe(true);
  });
  it('R-C-7 consanguinité : mâle avec ses filles probables', () => {
    expect(inbreedingRisk('m1', new Map([['f1', ['m1']], ['f2', ['m2']]]))).toEqual(['f1']);
  });
});
