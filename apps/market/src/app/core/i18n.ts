import { Injectable, inject, isDevMode, provideAppInitializer } from '@angular/core';
import { type RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { TranslocoService, provideTransloco, type Translation, type TranslocoLoader } from '@jsverse/transloco';
import { MARKET_LANGUAGES, type MarketLanguage, marketLanguage } from '@guettgui/domain';
import { firstValueFrom } from 'rxjs';
import fr from '../i18n/fr.json';
import { Local } from './local';

const LANGUAGES: Record<MarketLanguage, { name: string; short: string; dir: 'ltr' | 'rtl' }> = {
  fr: { name: 'Français', short: 'FR', dir: 'ltr' },
  ar: { name: 'العربية', short: 'ع', dir: 'rtl' },
};

/** Langue du site : celle choisie sur cet appareil, sinon l'arabe si le navigateur est en arabe, sinon le français. */
@Injectable({ providedIn: 'root' })
export class Language {
  private readonly local = inject(Local);
  readonly current = marketLanguage(this.local.read<string | null>('language', null) ?? navigator.language.split('-')[0]);
  readonly others = MARKET_LANGUAGES.filter((l) => l !== this.current).map((code) => ({ code, ...LANGUAGES[code] }));

  /** Sens d'écriture et langue de la page, avant le premier affichage. */
  apply() {
    document.documentElement.lang = this.current;
    document.documentElement.dir = LANGUAGES[this.current].dir;
  }
  /** La page se recharge à la même adresse : textes, sens et réponses du serveur changent ensemble. */
  use(language: MarketLanguage) {
    this.local.write('language', language);
    location.reload();
  }
}

/** Le français est embarqué ; l'arabe n'est téléchargé que par ceux qui le lisent. */
@Injectable({ providedIn: 'root' })
class InlineLoader implements TranslocoLoader {
  async getTranslation(language: string): Promise<Translation> {
    return language === 'ar' ? (await import('../i18n/ar.json')).default : fr;
  }
}

export function provideI18n() {
  return [
    provideTransloco({ config: { availableLangs: [...MARKET_LANGUAGES], defaultLang: 'fr', prodMode: !isDevMode(), missingHandler: { logMissingKey: true } }, loader: InlineLoader }),
    provideAppInitializer(() => {
      const language = inject(Language);
      const texts = inject(TranslocoService);
      language.apply();
      texts.setActiveLang(language.current);
      return firstValueFrom(texts.load(language.current));
    }),
    { provide: TitleStrategy, useClass: PageTitles },
  ];
}

export type Translate = (key: string, params?: Record<string, unknown>) => string;

/** Traducteur prêt pour les gabarits : `t('home.title')`. Avec `count`, la forme du pluriel (`clé_few`…) sert si la langue en a une. À appeler dans un contexte d'injection. */
export function injectT(): Translate {
  const service = inject(TranslocoService);
  const plural = new Intl.PluralRules(service.getActiveLang());
  return (key, params) => {
    const form = params && 'count' in params ? `${key}_${plural.select(Number(params['count']))}` : '';
    return service.translate<string>(form in service.getTranslation(service.getActiveLang()) ? form : key, params);
  };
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
