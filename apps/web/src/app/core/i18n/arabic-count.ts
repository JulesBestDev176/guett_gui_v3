/** Noms comptés : après 1, après 2, de 3 à 10, au-delà. */
const COUNTED: Array<[words: string, one: string, two: string, few: string, many: string]> = [
  ['بيضة', 'بيضة واحدة', 'بيضتين', 'بيضات', 'بيضة'],
  ['كتكوتًا|كتكوت', 'كتكوت واحد', 'كتكوتين', 'كتاكيت', 'كتكوتًا'],
  ['طائرًا|طائر', 'طائر واحد', 'طائرين', 'طيور', 'طائرًا'],
  ['يومًا|يوم', 'يوم واحد', 'يومين', 'أيام', 'يومًا'],
  ['أسبوعًا|أسبوع', 'أسبوع واحد', 'أسبوعين', 'أسابيع', 'أسبوعًا'],
  ['شهرًا|شهر', 'شهر واحد', 'شهرين', 'أشهر', 'شهرًا'],
];
const RULES = COUNTED.map(([words, ...forms]) => ({ test: new RegExp(`(\\d[\\d\\s\\u202f\\u00a0]*)[ \\u00a0](?:${words})(?![\\u0621-\\u0652])`, 'g'), forms }));

/** Accorde le nom au nombre qui le précède : l'arabe dit « 3 بيضات » mais « 20 بيضة », et n'écrit pas 1 ni 2 en chiffres. */
export function agree(text: string): string {
  if (!/\d/.test(text)) return text;
  // Après un nom en lettres latines, la marque garde le nombre du côté arabe : « Goliath، 8 أيام ».
  return RULES.reduce((t, { test, forms: [one, two, few, many] }) => t.replace(test, (_, digits: string) => {
    const n = Number(digits.replace(/\D/g, ''));
    if (n === 1) return one;
    if (n === 2) return two;
    return `${digits} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`;
  }), text.replace(/([،,·]) (?=\d)/g, '$1\u200f '));
}
