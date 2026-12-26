/** Ce que la personne veut, déduit de sa phrase. Règles fixes : rien n'est envoyé à un service d'IA. */
export type Intent =
  | { kind: 'laying'; count: number; group: Named | null }
  | { kind: 'ask'; topic: Topic }
  | { kind: 'open'; route: string; label: string }
  | { kind: 'yes' }
  | { kind: 'no' }
  | { kind: 'unknown' };

export type Topic = 'tasks' | 'eggs' | 'places' | 'chicks' | 'toCollect' | 'cash';

export interface Named {
  id: string;
  name: string;
}

/** Sans accents ni majuscules ni ponctuation : la dictée n'est pas régulière. */
export function plain(text: string): string {
  return text.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

const UNITS = ['zero', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize'];
const TENS: Record<string, number> = { vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60 };

/** Premier nombre de la phrase, en chiffres ou en lettres jusqu'à 69 (au-delà, la dictée écrit des chiffres). */
export function firstNumber(text: string): number | null {
  const words = plain(text).split(' ');
  for (const [i, word] of words.entries()) {
    if (/^\d+$/.test(word)) return Number(word);
    const tens = TENS[word];
    if (tens) {
      const unit = UNITS.indexOf(words[words[i + 1] === 'et' ? i + 2 : i + 1] ?? '');
      return tens + (unit > 0 && unit < 10 ? unit : 0);
    }
    const unit = UNITS.indexOf(word);
    if (unit === 10 && UNITS.indexOf(words[i + 1] ?? '') >= 7) return 10 + UNITS.indexOf(words[i + 1]!);
    // « un » est presque toujours un article.
    if (unit > 1) return unit;
  }
  return null;
}

/** Formulaires et listes que l'assistant sait ouvrir ; le premier qui convient gagne. */
const PAGES: Array<{ words: RegExp; route: string; label: string }> = [
  { words: /\b(commande|commander|reserver|vendre)\b/, route: '/ventes/commandes/nouvelle', label: 'Nouvelle commande' },
  { words: /\b(depense|depenses|achat|achete|paye)\b/, route: '/argent/depense', label: 'Nouvelle dépense' },
  { words: /\b(mort|morts|morte|mortes|deces)\b/, route: '/lots/deces', label: 'Déclarer un décès' },
  { words: /\b(malade|malades|maladie|sante|traitement|soigner)\b/, route: '/sante/episodes/nouveau', label: 'Santé' },
  { words: /\b(ponte|ramasse|ramasses|pondu)\b/, route: '/oeufs/ponte', label: 'Ponte' },
  { words: /\b(client|clients)\b/, route: '/clients', label: 'Clients' },
  { words: /\b(alerte|alertes)\b/, route: '/alertes', label: 'Alertes' },
  { words: /\b(rapport|rapports|bilan)\b/, route: '/bilans', label: 'Bilans' },
  { words: /\b(prix|tarif|tarifs)\b/, route: '/ventes/prix', label: 'Prix' },
];

const TOPICS: Array<{ words: RegExp; topic: Topic }> = [
  { words: /\b(encaisser|doit|doivent|creance|creances|impaye|impayes)\b/, topic: 'toCollect' },
  { words: /\b(caisse|solde)\b/, topic: 'cash' },
  { words: /\b(place|places|couveuse|couveuses|incubateur)\b/, topic: 'places' },
  { words: /\b(poussin|poussins)\b/, topic: 'chicks' },
  { words: /\b(faire|programme|taches|tache|urgent|retard)\b/, topic: 'tasks' },
  { words: /\b(oeuf|oeufs|stock)\b/, topic: 'eggs' },
];

export function understand(text: string, groups: Named[]): Intent {
  const said = plain(text);
  if (/^(oui|ok|d accord|vas y|enregistre|valide|confirme|c est bon)\b/.test(said) && firstNumber(said) === null) return { kind: 'yes' };
  if (/^(non|annule|annuler|stop|laisse)\b/.test(said)) return { kind: 'no' };

  const asking = /\b(combien|quel|quelle|quels|quelles|qui|quoi|reste|il y a|est ce que)\b/.test(said);
  const count = firstNumber(said);
  if (!asking && count !== null && /\b(oeuf|oeufs|ponte|ramasse|pondu)\b/.test(said) && !/\b(commande|vendre|vendu|depense)\b/.test(said)) {
    const named = groups.filter((g) => said.includes(plain(g.name)));
    const group = named.length === 1 ? named[0]! : groups.length === 1 ? groups[0]! : null;
    return { kind: 'laying', count, group };
  }

  const topic = TOPICS.find((t) => t.words.test(said));
  const page = PAGES.find((p) => p.words.test(said));
  if (page && !(asking && topic)) return { kind: 'open', route: page.route, label: page.label };
  return topic ? { kind: 'ask', topic: topic.topic } : { kind: 'unknown' };
}
