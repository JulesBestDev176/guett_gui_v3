import type { TaskKind, TodayTask } from '@guettgui/contracts';
import type { IconName } from '../../../shared/ui';

/** Une carte du carrousel d'accueil : `scene` est la place du décor où le fermier va marcher. */
export interface Slide {
  id: string;
  scene: number;
  icon: IconName;
  tone: 'late' | 'soon' | 'calm';
  tag: string;
  title: string;
  sub: string | null;
  action: string;
  route: string;
}

/** Décor de chaque tâche : 0 livraison, 1 œufs et couveuses, 2 poussins, 3 argent. Et le verbe court du bouton. */
const TASK: Record<TaskKind, { scene: number; action: string }> = {
  DELIVERY: { scene: 0, action: 'Livrer' },
  LAYING: { scene: 1, action: 'Noter' },
  CANDLING: { scene: 1, action: 'Mirer' },
  TURNING: { scene: 1, action: 'Voir' },
  HATCH: { scene: 1, action: 'Noter' },
  CLOSE: { scene: 1, action: 'Clôturer' },
  FILL_INCUBATOR: { scene: 1, action: 'Charger' },
  TRANSFER: { scene: 2, action: 'Sortir' },
  VACCINATION: { scene: 2, action: 'Voir' },
  RECURRING_EXPENSE: { scene: 3, action: 'Confirmer' },
};

/**
 * Une carte par décor, dans l'ordre des tâches (les retards d'abord), puis l'argent à encaisser.
 * Sans rien à faire, une seule carte le dit.
 */
export function buildSlides(tasks: TodayTask[], toCollectMinor: number, money: (minor: number) => string): Slide[] {
  const slides: Slide[] = [];
  for (const t of tasks) {
    const { scene, action } = TASK[t.kind];
    if (slides.some((s) => s.scene === scene)) continue;
    const late = t.status === 'LATE';
    slides.push({
      id: t.id,
      scene,
      icon: late ? 'warning' : t.time ? 'clock' : 'calendar',
      tone: late ? 'late' : t.time ? 'soon' : 'calm',
      tag: late ? 'En retard' : t.time ? `À ${t.time}` : 'Aujourd’hui',
      title: t.label,
      sub: t.detail,
      action,
      route: t.route,
    });
  }
  if (toCollectMinor > 0 && !slides.some((s) => s.scene === 3)) {
    slides.push({ id: 'to-collect', scene: 3, icon: 'wallet', tone: 'calm', tag: 'Argent', title: `${money(toCollectMinor)} à encaisser`, sub: 'Chez vos clients', action: 'Voir', route: '/argent?voir=encaisser' });
  }
  if (!tasks.length) {
    slides.unshift({ id: 'done', scene: 1, icon: 'check', tone: 'calm', tag: 'Aujourd’hui', title: 'Tout est fait', sub: 'Rien d’autre à faire', action: 'Élevage', route: '/elevage' });
  }
  return slides;
}
