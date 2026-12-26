import type { LocalDate } from '@guettgui/domain';
import { NO, YES, dayIn, nameAt, numbers, plain } from './words';

const read = (t: string) => numbers(plain(t).split(' ')).map((n) => n.value);
const today = '2026-12-26' as LocalDate; // samedi
const day = (t: string, future = false) => {
  const w = plain(t).split(' ');
  return dayIn(w, numbers(w), today, future)?.date ?? null;
};

describe('assistant : lire une phrase', () => {
  it.each([
    ['24 œufs', [24]], ['vingt-quatre œufs', [24]], ['trente et un', [31]], ['dix-huit', [18]], ['soixante-douze', [72]], ['quatre-vingt-dix-sept', [97]],
    ['deux cents', [200]], ['deux mille cinq cents francs', [2500]], ['15 000 francs', [15000]], ['15 mille', [15000]], ['mille', [1000]], ['cent vingt', [120]],
    ['24 œufs dont 2 cassés', [24, 2]], ['aucun chiffre', []], ['3 coqs et 12 poules', [3, 12]], ['quatre-vingts', [80]],
  ])('français : « %s »', (text, expected) => expect(read(text)).toEqual(expected));

  it.each([
    ['ñaar', 2], ['ñett', 3], ['ñeent', 4], ['juróom', 5], ['juróom benn', 6], ['juróom ñaar', 7], ['juróom-ñett', 8], ['juróom ñeent', 9], ['fukk', 10], ['fukk ak benn', 11],
    ['fukk ak juróom ñaar', 17], ['ñaar fukk', 20], ['ñaar fukk ak ñeent', 24], ['fanweer', 30], ['fanweer ak ñaar', 32], ['juróom fukk', 50], ['juróom ñaar fukk', 70],
    ['téeméer', 100], ['ñaari téeméer', 200], ['ñaari téeméer ak fukk', 210], ['junni', 1000], ['ñaari junni', 2000], ['fukk ak juróomi junni', 15000], ['ñaari nen', 2],
  ])('wolof : « %s » = %i', (text, expected) => expect(read(text)).toEqual([expected]));

  it('ne fait pas confiance à « un » ou « benn » seul', () => {
    expect(numbers(['un', 'oeuf'])[0]).toMatchObject({ value: 1, weak: true });
    expect(numbers(['benn', 'nen'])[0]).toMatchObject({ value: 1, weak: true });
  });

  it.each([
    ['hier', '2026-12-25'], ['démb', '2026-12-25'], ['avant-hier', '2026-12-24'], ['tey', '2026-12-26'], ['aujourd’hui', '2026-12-26'], ['le 12 décembre', '2026-12-12'], ['jeudi', '2026-12-24'], ['il y a 3 jours', '2026-12-23'], ['24 œufs', null],
  ])('jour passé : « %s »', (text, expected) => expect(day(text)).toBe(expected));

  it.each([['demain', '2026-12-27'], ['suba', '2026-12-27'], ['après-demain', '2026-12-28'], ['dans 5 jours', '2026-12-31'], ['lundi', '2026-12-28'], ['le 3 janvier', '2027-01-03']])(
    'jour à venir : « %s »', (text, expected) => expect(day(text, true)).toBe(expected),
  );

  it('reconnaît un nom malgré la dictée', () => {
    expect(nameAt(['pour', 'rainbo'], 'Rainbow')).toEqual({ from: 1, to: 2 });
    expect(nameAt(['geante', 'bleue'], 'Géante bleue')).toEqual({ from: 0, to: 2 });
    expect(nameAt(['la', 'ponte'], 'Goliath')).toBeNull();
    expect(nameAt(['ana'], 'Awa')).toBeNull();
  });

  it('reconnaît oui et non dans les deux langues', () => {
    for (const t of ['Oui', 'Waaw', 'd’accord', 'Baax na']) expect(YES.test(plain(t))).toBe(true);
    for (const t of ['Non', 'Déedéet', 'Annule']) expect(NO.test(plain(t))).toBe(true);
  });
});
