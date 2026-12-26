import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, effect, inject, input, signal, viewChild } from '@angular/core';
import { Art } from '../core/art';
import { Page } from '../core/page';
import { type HeroControl, mountHero, type Place } from '../scenes/hero';
import { mountRoad } from '../scenes/road';
import { calm } from '../scenes/shared';
import { Icon } from './icon';

export interface HeroPlace extends Place {
  name: string;
}

/** Grande scène d'ouverture. Le contenu projeté est le texte ; les boutons mènent d'un lieu à l'autre. */
@Component({
  selector: 'gm-hero',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section #hero class="hero" [style.background]="places()[0]?.color" [attr.aria-label]="label()"><div class="wrap hero-text"><ng-content /></div>
    <div #world class="world"><div class="places">@if (places().length > 1) {
      @for (p of places(); track $index) { <button type="button" [attr.aria-pressed]="$index === at()" (click)="go($index)">{{ p.name }}</button> }
      <button type="button" class="round" [attr.aria-label]="playing() ? t('hero.pause') : t('hero.play')" (click)="toggle()"><gm-icon [name]="playing() ? 'pause' : 'play'" /></button> }</div></div></section>`,
})
export class Hero extends Page {
  readonly places = input.required<HeroPlace[]>();
  readonly label = input.required<string>();
  protected readonly at = signal(0);
  protected readonly playing = signal(!calm.matches);
  private readonly hero = viewChild.required<ElementRef<HTMLElement>>('hero');
  private readonly world = viewChild.required<ElementRef<HTMLElement>>('world');
  private readonly art = inject(Art);
  private control: HeroControl | null = null;

  constructor() {
    super();
    effect(() => {
      const book = this.art.book();
      const places = this.places();
      this.control?.destroy();
      this.control = book && places.length ? mountHero(this.hero().nativeElement, this.world().nativeElement, places, book, (i) => this.at.set(i)) : null;
    });
    inject(DestroyRef).onDestroy(() => this.control?.destroy());
  }

  protected go(i: number) {
    this.playing.set(false);
    this.control?.goTo(i);
  }
  protected toggle() {
    this.playing.update((p) => !p);
    this.control?.play(this.playing());
  }
}

/** « Comment ça marche » : quatre étapes menées par le défilement. */
@Component({
  selector: 'gm-road',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section #road class="road" [attr.aria-label]="t('road.label')"><div #scene class="scene"><div class="wrap words"><ol>
    <li class="now"><h2>{{ t('road.t1') }}</h2><p>{{ t('road.p1') }}</p></li><li><h2>{{ market.free ? t('road.t2free') : t('road.t2') }}</h2><p>{{ market.free ? t('road.p2free') : t('road.p2') }}</p></li>
    <li><h2>{{ t('road.t3') }}</h2><p>{{ t('road.p3') }}</p></li><li><h2>{{ t('road.t4') }}</h2><p>{{ t('road.p4') }}</p></li></ol><div class="progress" aria-hidden="true"><i></i><i></i><i></i><i></i></div></div></div></section>`,
})
export class Road extends Page {
  private readonly road = viewChild.required<ElementRef<HTMLElement>>('road');
  private readonly scene = viewChild.required<ElementRef<HTMLElement>>('scene');
  private readonly art = inject(Art);

  constructor() {
    super();
    effect((onCleanup) => {
      const book = this.art.book();
      if (book) onCleanup(mountRoad(this.road().nativeElement, this.scene().nativeElement, book));
    });
  }
}
