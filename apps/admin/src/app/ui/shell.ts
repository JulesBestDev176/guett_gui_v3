import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Session } from '../core/session';

@Component({
  selector: 'ga-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-dvh lg:flex">
      <header class="border-b border-line bg-white p-4 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col lg:border-b-0 lg:border-r lg:p-5">
        <img src="logo.webp" width="900" height="314" alt="Ngunu gui" class="h-auto w-36 lg:w-44" />
        <nav class="mt-3 flex gap-1 overflow-x-auto lg:mt-6 lg:flex-col" aria-label="Navigation principale">
          @for (l of links; track l.path) {
            <a [routerLink]="l.path" routerLinkActive="!bg-tint !text-deep" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: l.path === '/' }"
              class="whitespace-nowrap rounded-xl px-3 py-2.5 font-semibold text-text no-underline hover:bg-canvas">{{ l.label }}</a>
          }
        </nav>
        <div class="mt-3 flex items-center justify-between gap-3 lg:mt-auto lg:block">
          <p class="hint truncate">{{ session.name() }}</p>
          <button type="button" class="btn lg:mt-2 lg:w-full" (click)="session.logout()">Se déconnecter</button>
        </div>
      </header>
      <main class="mx-auto w-full min-w-0 max-w-[1120px] p-4 lg:p-8"><router-outlet /></main>
    </div>
  `,
})
export class Shell {
  protected readonly session = inject(Session);
  protected readonly links = [
    { path: '/', label: 'Vue d’ensemble' },
    { path: '/elevages', label: 'Élevages' },
    { path: '/tarifs', label: 'Tarifs et réglages' },
  ];
}
