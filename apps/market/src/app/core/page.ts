import { Directive, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiError, Api } from './api';
import { injectT } from './i18n';
import { COLORS, Market } from './market';
import { Toast } from './toast';

/** Donnée chargée depuis l'API : garde l'ancienne valeur pendant une relecture et ignore les réponses dépassées. */
export class Load<T> {
  readonly data = signal<T | undefined>(undefined);
  readonly error = signal<unknown>(null);
  private turn = 0;
  constructor(private readonly fetcher: () => Promise<T>, now = true) {
    if (now) void this.run();
  }
  async run() {
    const turn = ++this.turn;
    this.error.set(null);
    try {
      const value = await this.fetcher();
      if (turn === this.turn) this.data.set(value);
    } catch (e) {
      if (turn === this.turn) this.error.set(e);
    }
  }
}

/** Outils communs aux écrans : textes, mise en forme, action avec attente et message d'erreur. */
@Directive()
export abstract class Page {
  protected readonly t = injectT();
  protected readonly api = inject(Api);
  protected readonly router = inject(Router);
  protected readonly market = inject(Market);
  protected readonly toast = inject(Toast);
  protected readonly colors = COLORS;
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);

  protected explain(e: unknown): string {
    if (e instanceof ApiError) return e.message || (e.status === 0 ? this.t('errors.offline') : this.t('errors.server'));
    return this.t('errors.unknown');
  }

  /** Une action à la fois ; l'erreur s'affiche dans `problem` et, si demandé, dans un message. */
  protected async act(action: () => Promise<void>, quiet = false): Promise<boolean> {
    if (this.busy()) return false;
    this.busy.set(true);
    this.problem.set(null);
    try {
      await action();
      return true;
    } catch (e) {
      this.problem.set(this.explain(e));
      if (!quiet) this.toast.show(this.explain(e));
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  /** Champs d'un formulaire envoyé, sans espaces autour. */
  protected fields(e: Event): Record<string, string> {
    e.preventDefault();
    return Object.fromEntries([...new FormData(e.target as HTMLFormElement)].map(([k, v]) => [k, typeof v === 'string' ? v.trim() : '']));
  }
}
