import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { markWelcomed } from '../../../core/auth/guards';
import { Scene } from '../../../shared/scene/scene';
import { LanguageButton } from '../../../shared/ui';
import { tr } from '../../../core/i18n/i18n';

/** Les quatre étapes de l'accueil : le fermier marche d'un décor au suivant. */
const steps = () => [
  { title: tr('pages.welcome.eggsTitle'), text: tr('pages.welcome.eggsText') },
  { title: tr('pages.welcome.incubatorsTitle'), text: tr('pages.welcome.incubatorsText') },
  { title: tr('pages.welcome.salesTitle'), text: tr('pages.welcome.salesText') },
  { title: tr('pages.welcome.teamTitle'), text: tr('pages.welcome.teamText') },
];
/** Temps pour que le fermier sorte de l'écran avant de changer de page. */
const LEAVE_MS = 700;

/** Première ouverture : présentation en quatre étapes, puis inscription ou connexion. */
@Component({
  selector: 'gg-welcome',
  imports: [LanguageButton, Scene],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex min-h-dvh max-w-[440px] flex-col overflow-hidden px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(34px,env(safe-area-inset-top))]">
      <div class="flex items-center justify-between">
        <p class="flex items-center gap-2.5 text-[20px] font-bold tracking-[-0.01em] text-deep"><img src="brand/mark-deep.png" width="30" height="33" alt="" class="h-[33px] w-[30px]" /><span>Ngunu <span class="text-[#0e8259]">gui</span></span></p>
        <gg-language class="ms-auto" />
        <button type="button" class="btn btn-ghost -me-2.5" (click)="leave('/connexion')">{{ last() ? tr('common.signIn') : tr('pages.welcome.skip') }}</button>
      </div>
      <gg-scene name="welcome" class="-mx-6 mt-2 !w-[calc(100%+48px)]" [step]="step()" (swiped)="turn($event)" />
      @for (s of [current()]; track s.title) {
        <div class="mt-3 min-h-[112px] animate-page" aria-live="polite">
          <h1 class="text-[25px] font-bold leading-tight">{{ s.title }}</h1>
          <p class="mt-2 text-[16px] text-text">{{ s.text }}</p>
        </div>
      }
      <div class="-ms-2 flex">
        @for (s of steps; track s.title; let i = $index) {
          <button type="button" class="flex h-11 items-center border-0 bg-transparent px-[5px]" [attr.aria-label]="tr('pages.welcome.step', { n: (i + 1), steps: steps.length })" [attr.aria-current]="i === step() ? 'step' : null" (click)="step.set(i)">
            <span class="block h-2 rounded-full transition-[width,background] duration-300" [class]="i === step() ? 'w-[26px] bg-deep' : 'w-2 bg-[#b4ccbe]'"></span>
          </button>
        }
      </div>
      <div class="mt-auto pt-3">
        @if (last()) { <button type="button" class="btn btn-primary" (click)="leave('/inscription')">{{ tr('common.createFarm') }}</button> }
        @else { <button type="button" class="btn btn-primary" (click)="turn(1)">{{ tr('common.next') }}</button> }
      </div>
    </main>
  `,
})
export class WelcomePage {
  protected readonly tr = tr;
  private readonly router = inject(Router);
  protected readonly steps = steps();
  protected readonly step = signal(0);
  protected readonly current = computed(() => this.steps[this.step()]!);
  protected readonly last = computed(() => this.step() === this.steps.length - 1);
  private readonly scene = viewChild(Scene);

  protected turn(by: 1 | -1) {
    this.step.update((s) => Math.min(this.steps.length - 1, Math.max(0, s + by)));
  }

  /** Le fermier s'en va avant que la page suivante n'arrive. */
  protected leave(url: string) {
    markWelcomed();
    this.scene()?.leave();
    const wait = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : LEAVE_MS;
    setTimeout(() => void this.router.navigateByUrl(url), wait);
  }
}
