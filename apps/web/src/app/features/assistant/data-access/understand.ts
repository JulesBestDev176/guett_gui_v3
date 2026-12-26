import { FARM_ACTIONS } from './actions/farm';
import { MONEY_ACTIONS } from './actions/money';
import { SALES_ACTIONS } from './actions/sales';
import { SAID } from './actions/common';
import { topicOf } from './answers';
import type { Action } from './dialog';
import { numbers, plain } from './words';

export type Intent =
  | { kind: 'do'; action: Action }
  | { kind: 'ask'; topic: string }
  | { kind: 'open'; route: string }
  | { kind: 'unknown' };

/** L'argent et les ventes d'abord : « acheter un vaccin » est une dépense, pas une vaccination. */
export const ACTIONS: Action[] = [...MONEY_ACTIONS, ...SALES_ACTIONS, ...FARM_ACTIONS];

/** Pages ouvertes à la demande, et réglages qui se font avec les yeux. */
const PAGES: Array<{ words: RegExp; route: string }> = [
  { words: /\b(invite[a-z]*|membres?|associes?)\b/, route: '/parametres/membres' },
  { words: /\b(races?|xeet)\b/, route: '/parametres/races' },
  { words: /\b(parametres?|reglages?)\b/, route: '/parametres' },
  { words: /\b(bilans?|rapports?|statistiques?)\b/, route: '/bilans' },
  { words: /\bclients?\b/, route: '/clients' },
  { words: /\b(prix|tarifs?)\b/, route: '/ventes/prix' },
  { words: /\b(commandes?|ventes?)\b/, route: '/ventes' },
  { words: /\b(caisse|argent|depenses?)\b/, route: '/argent' },
  { words: /\bcouveuses?\b/, route: '/couveuses' },
  { words: /\blots?\b/, route: '/lots' },
  { words: /\boeufs?\b/, route: '/oeufs' },
  { words: /\bstocks?\b/, route: '/stocks' },
  { words: /\bsante\b/, route: '/sante' },
  { words: /\bcompte\b/, route: '/compte' },
];

/** Ce que la personne veut. Règles fixes, dans l'application : rien n'est envoyé à un service d'IA pour comprendre. */
export function understand(text: string): Intent {
  const s = plain(text);
  if (/\b(ouvre|ouvrir|montre|montrer|va|aller|affiche|ubbil|wonal)\b/.test(s) && !numbers(s.split(' ')).some((n) => !n.weak)) {
    const page = PAGES.find((p) => p.words.test(s));
    if (page && !/\b(sacs?|saaku|bidon|aliment)\b/.test(s)) return { kind: 'open', route: page.route };
  }
  const topic = topicOf(text);
  // « Il y a des œufs ? » interroge ; « il y a 2 morts » informe.
  const asking = SAID.asking.test(s) || /\bil y a\b/.test(s) && !numbers(s.split(' ')).length;
  if (asking && topic) return { kind: 'ask', topic };
  const action = ACTIONS.find((a) => a.heard(s));
  if (action) return { kind: 'do', action };
  const page = PAGES.find((p) => p.words.test(s));
  return topic ? { kind: 'ask', topic } : page ? { kind: 'open', route: page.route } : { kind: 'unknown' };
}
