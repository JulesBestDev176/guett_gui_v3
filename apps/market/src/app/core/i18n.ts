import { Injectable, inject, isDevMode, provideAppInitializer } from '@angular/core';
import { type RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { TranslocoService, provideTransloco, type Translation, type TranslocoLoader } from '@jsverse/transloco';
import { firstValueFrom, of } from 'rxjs';
import fr from '../i18n/fr.json';

/** Textes embarqués dans le bundle : pas d'aller-retour réseau. */
@Injectable({ providedIn: 'root' })
class InlineLoader implements TranslocoLoader {
  getTranslation() {
    return of(fr as Translation);
  }
}

export function provideI18n() {
  return [
    provideTransloco({ config: { availableLangs: ['fr'], defaultLang: 'fr', fallbackLang: 'fr', prodMode: !isDevMode(), missingHandler: { logMissingKey: true } }, loader: InlineLoader }),
    provideAppInitializer(() => firstValueFrom(inject(TranslocoService).load('fr'))),
    { provide: TitleStrategy, useClass: PageTitles },
  ];
}

export type Translate = (key: string, params?: Record<string, unknown>) => string;

/** Traducteur prêt pour les gabarits : `t('home.title')`. À appeler dans un contexte d'injection. */
export function injectT(): Translate {
  const service = inject(TranslocoService);
  return (key, params) => service.translate<string>(key, params);
}

/** Le titre d'une route est une clé de traduction ; une page de détail le précise avec `set`. */
@Injectable({ providedIn: 'root' })
export class PageTitles extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly t = injectT();

  updateTitle(state: RouterStateSnapshot) {
    const key = this.buildTitle(state);
    this.set(key ? this.t(key) : null);
  }

  set(name: string | null) {
    const site = this.t('site.name');
    this.title.setTitle(name ? `${name} | ${site}` : site);
  }
}
