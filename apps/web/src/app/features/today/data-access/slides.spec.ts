import { describe, expect, it } from 'vitest';
import type { TodayTask } from '@guettgui/contracts';
import { buildSlides } from './slides';

const task = (id: string, kind: TodayTask['kind'], over: Partial<TodayTask> = {}): TodayTask => ({ id, kind, label: id, detail: null, route: `/${id}`, status: 'TODO', time: null, ...over });
const money = (n: number) => `${n} F`;

describe('cartes de l’accueil', () => {
  it('garde une seule carte par décor, dans l’ordre des tâches', () => {
    const slides = buildSlides([task('livrer', 'DELIVERY', { status: 'LATE' }), task('mirer', 'CANDLING'), task('tourner', 'TURNING', { time: '18:00' }), task('sortir', 'TRANSFER')], 0, money);
    expect(slides.map((s) => [s.id, s.scene, s.tone])).toEqual([['livrer', 0, 'late'], ['mirer', 1, 'calm'], ['sortir', 2, 'calm']]);
  });

  it('ajoute l’argent à encaisser seulement s’il y en a', () => {
    expect(buildSlides([task('mirer', 'CANDLING')], 500, money).at(-1)?.title).toBe('500 F à encaisser');
    expect(buildSlides([task('mirer', 'CANDLING')], 0, money)).toHaveLength(1);
  });

  it('dit que tout est fait quand il n’y a plus de tâche', () => {
    expect(buildSlides([], 0, money).map((s) => s.title)).toEqual(['Tout est fait']);
  });
});
