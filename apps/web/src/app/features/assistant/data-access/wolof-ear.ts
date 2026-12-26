import { plain, squash } from './words';

/**
 * Le modèle wolof écrit ce qu'il entend, lettre à lettre : « findal ñaar fokk neen » pour « bindal ñaar fukki nen ».
 * Chaque mot proche d'un mot de l'élevage est ramené à celui-ci ; les autres (noms de clients, de races) restent tels quels.
 */
const WORDS = [
  'bindal', 'bind', 'dajale', 'genne', 'dugal', 'jaay', 'jaaynaa', 'jënd', 'jëndal', 'feyal', 'yokkal', 'walbati', 'walbatiku', 'toxal', 'yóbbu', 'jotale', 'ubbil', 'soppi', 'peese', 'xaajal', 'ñakkal',
  'benn', 'ñaar', 'ñaari', 'ñett', 'ñetti', 'ñeent', 'ñeenti', 'juróom', 'juróomi', 'benni', 'fukk', 'fukki', 'fanweer', 'téeméer', 'téeméeri', 'junni',
  'cuuj', 'ginaar', 'sëkk', 'garab', 'feebar', 'dundu', 'saaku', 'xaalis', 'dërëm', 'kiliyaan', 'komaand', 'barab', 'juddu', 'ndox', 'kuraŋ',
  'ñaata', 'waaw', 'déedéet', 'démb', 'suba', 'ayubés', 'dibéer', 'altine', 'talaata', 'àllarba', 'alxames', 'àjjuma', 'gaawu', 'leneen', 'lekk',
];
/** Mots français dits à la wolof, dans l'écriture du modèle ; et réponses courtes, trop brèves pour être comparées. */
const HEARD: Record<string, string> = {
  kuwes: 'couveuse', kuwas: 'couveuse', kuwase: 'couveuse', kuwese: 'couveuse', kes: 'caisse', kese: 'caisse', ses: 'caisse', sese: 'caisse', kesbi: 'caisse bi',
  stok: 'stock', istok: 'stock', aliman: 'aliment', waksin: 'vaccin', bus: 'poussin', busin: 'poussin', alert: 'alerte', wawu: 'waaw', wau: 'waaw', wa: 'waaw', bale: 'poulet', kliyan: 'kiliyaan', temeya: 'téeméer', suki: 'fukki',
};

/** Même son, même écriture : p/b, v/w, o/u, kh/x… se confondent à l'oreille du modèle. */
const sound = (word: string) => squash(plain(word).replace(/ /g, '').replace(/ou/g, 'u').replace(/kh|q/g, 'x').replace(/th|ch/g, 'c').replace(/p/g, 'b').replace(/v/g, 'w').replace(/o/g, 'u').replace(/z/g, 's'));

const KNOWN = new Map(WORDS.map((w) => [sound(w), w]));
/** Attaques que le modèle échange : « findal » pour « bindal », « sukki » pour « fukki ». */
const SOFT = /^[bfms]/;

function nearest(key: string): string | null {
  const exact = KNOWN.get(key);
  if (exact) return exact;
  if (key.length < 4) return null;
  for (const [k, word] of KNOWN) {
    if (k.length >= 4 && (k[0] === key[0] || SOFT.test(k) && SOFT.test(key)) && oneApart(key, k)) return word;
  }
  return null;
}

/** Une seule lettre changée, ajoutée ou oubliée ; pas la dernière voyelle, qui porte la grammaire (« ñaar » et « ñaari »). */
function oneApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [ra, rb] = a.length === b.length ? [i + 1, i + 1] : a.length > b.length ? [i + 1, i] : [i, i + 1];
  return a.slice(ra) === b.slice(rb);
}

export function tidyWolof(text: string): string {
  const said = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < said.length; ) {
    // Mots coupés en deux ou trois (« fan weer », « ku wa se ») : on recolle seulement si le tout est exactement connu.
    const glued = [3, 2].find((n) => i + n <= said.length && said.slice(i, i + n).some((w) => w.length <= 4) && known(sound(said.slice(i, i + n).join(''))));
    const n = glued ?? 1;
    const key = sound(said.slice(i, i + n).join(''));
    // « ñaa » n'existe pas, contrairement à « naa » : c'est « ñaar » dont la fin s'est perdue.
    if (n === 1 && /^ñaa$/i.test(said[i]!)) said[i] = 'ñaar';
    out.push(HEARD[key] ?? (glued ? KNOWN.get(key)! : /\d/.test(said[i]!) ? said[i]! : nearest(key) ?? said[i]!));
    i += n;
  }
  return out.join(' ');
}

const known = (key: string) => key.length >= 5 && (key in HEARD || KNOWN.has(key));
