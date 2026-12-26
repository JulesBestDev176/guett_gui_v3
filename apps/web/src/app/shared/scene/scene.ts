import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { tr } from '../../core/i18n/i18n';
import { language } from '../../core/i18n/language';
import { createWalker, type Walker } from './walker';

/** Décors livrés dans `public/scenes` : largeur d'une scène et place du fermier dans chacune. */
const SCENES = {
  welcome: { width: 960, places: [310, 232, 430, 190], ratio: '720 / 740' },
  home: { width: 1000, places: [945, 925, 945, 940, 945], ratio: '1129 / 680' },
  breeding: { width: 1030, places: [250, 250, 250, 250], ratio: '1084 / 656' },
  sales: { width: 1030, places: [250, 250, 250, 250], ratio: '1084 / 656' },
  money: { width: 1030, places: [250, 250, 250, 250], ratio: '1084 / 656' },
} as const;

export type SceneName = keyof typeof SCENES;

const cache = new Map<SceneName, Promise<string>>();
function load(name: SceneName): Promise<string> {
  let file = cache.get(name);
  if (!file) {
    file = fetch(`scenes/${name}.svg`).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.text();
    });
    file.catch(() => cache.delete(name));
    cache.set(name, file);
  }
  return file;
}

/** En arabe, le fermier avance de droite à gauche comme la lecture ; les écriteaux restent lisibles et sont traduits. */
function mirror(svg: SVGSVGElement) {
  svg.style.transform = 'scaleX(-1)';
  for (const sign of svg.querySelectorAll('text')) {
    sign.setAttribute('transform', `translate(${2 * Number(sign.getAttribute('x'))} 0) scale(-1 1)`);
    const word = sign.textContent.trim();
    if (word in SIGNS) sign.textContent = tr(SIGNS[word]!);
  }
}
const SIGNS: Record<string, string> = { 'Œufs': 'common.eggs', 'Poulets': 'scene.chickens', 'Poussins': 'scene.chicks' };

/** Distance (px) à partir de laquelle un glissement du doigt change d'étape. */
const SWIPE = 36;

/**
 * Décor illustré où le fermier marche jusqu'à l'étape demandée. Purement décoratif : l'information est dans la page,
 * et sans réseau ni fichier la place reste vide sans gêner.
 */
@Component({
  selector: 'gg-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block w-full overflow-hidden select-none touch-pan-y',
    'aria-hidden': 'true',
    '[style.aspect-ratio]': 'ratio()',
    '(pointerdown)': 'start = $event.clientX',
    '(pointerup)': 'swipe($event)',
    '(pointercancel)': 'start = null',
    '(dragstart)': '$event.preventDefault()',
  },
  template: `<div #host class="size-full [&>svg]:block [&>svg]:size-full"></div>`,
})
export class Scene {
  readonly name = input.required<SceneName>();
  readonly step = input(0);
  /** Le monde de l'accueil boucle : passer de la dernière à la première scène continue tout droit. */
  readonly loop = input(false);
  /** Glissement du doigt : +1 vers la suite, −1 vers l'arrière. */
  readonly swiped = output<1 | -1>();

  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly walker = signal<Walker | null>(null);
  protected start: number | null = null;

  protected ratio() {
    return SCENES[this.name()].ratio;
  }

  constructor() {
    let alive = true;
    inject(DestroyRef).onDestroy(() => {
      alive = false;
      this.walker()?.stop();
    });
    effect(() => {
      const name = this.name();
      const host = this.host().nativeElement;
      void load(name).then((text) => {
        if (!alive || name !== this.name()) return;
        const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
        host.replaceChildren(document.importNode(svg, true));
        if (language === 'ar') mirror(host.firstElementChild as SVGSVGElement);
        // Dans un cadre plus large que le dessin (grand téléphone), on remplit en gardant le sol.
        host.firstElementChild!.setAttribute('preserveAspectRatio', 'xMaxYMax slice');
        const walker = createWalker(host.firstElementChild as SVGSVGElement, SCENES[name].width, SCENES[name].places);
        if (this.step() > 0) walker.goTo(this.step());
        else if (name === 'home') walker.enterFromRight();
        else if (name !== 'welcome') walker.enter();
        this.walker.set(walker);
      }, () => undefined);
    });
    effect(() => {
      const walker = this.walker();
      const step = this.step();
      if (!walker) return;
      if (this.loop()) {
        if (walker.at() >= 4) walker.shift(-4);
        if (step === 0 && walker.at() === 3) return walker.goTo(4);
      }
      walker.goTo(step);
    });
  }

  /** Le fermier s'en va par la droite (changement d'écran). */
  leave() {
    this.walker()?.leave();
  }

  protected swipe(e: PointerEvent) {
    if (this.start === null) return;
    const d = e.clientX - this.start;
    this.start = null;
    if (Math.abs(d) > SWIPE) this.swiped.emit(d < 0 === (language !== 'ar') ? 1 : -1);
  }
}
