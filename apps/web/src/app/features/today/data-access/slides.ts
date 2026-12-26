import type { TaskKind, TodayTask } from '@guettgui/contracts';
import type { IconName } from '../../../shared/ui';
import { tr } from '../../../core/i18n/i18n';
import { serverText } from '../../../core/i18n/server-text';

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
  DELIVERY: { scene: 0, action: 'common.deliver' },
  LAYING: { scene: 1, action: 'common.record' },
  CANDLING: { scene: 1, action: 'pages.slides.candle' },
  TURNING: { scene: 1, action: 'common.see' },
  HATCH: { scene: 1, action: 'common.record' },
  CLOSE: { scene: 1, action: 'common.close' },
  FILL_INCUBATOR: { scene: 1, action: 'common.load' },
  TRANSFER: { scene: 2, action: 'common.takeOut' },
  VACCINATION: { scene: 2, action: 'common.see' },
  RECURRING_EXPENSE: { scene: 3, action: 'common.confirm' },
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
      tag: late ? tr('common.late') : t.time ? tr('pages.slides.at', { time: t.time }) : tr('common.today'),
      title: serverText(t.label),
      sub: t.detail && serverText(t.detail),
      action: tr(action),
      route: t.route,
    });
  }
  if (toCollectMinor > 0 && !slides.some((s) => s.scene === 3)) {
    slides.push({ id: 'to-collect', scene: 3, icon: 'wallet', tone: 'calm', tag: tr('common.money'), title: tr('pages.slides.toCollect', { toCollectMinor: money(toCollectMinor) }), sub: tr('pages.slides.atCustomers'), action: tr('common.see'), route: '/argent?voir=encaisser' });
  }
  if (!tasks.length) {
    slides.unshift({ id: 'done', scene: 1, icon: 'check', tone: 'calm', tag: tr('common.today'), title: tr('pages.slides.allDone'), sub: tr('pages.slides.nothingElse'), action: tr('common.farm'), route: '/elevage' });
  }
  return slides;
}
