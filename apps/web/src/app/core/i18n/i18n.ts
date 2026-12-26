import { Injectable, Pipe, type PipeTransform, inject, isDevMode, provideAppInitializer } from '@angular/core';
import { TranslocoService, provideTransloco, type Translation, type TranslocoLoader } from '@jsverse/transloco';
import { firstValueFrom, of } from 'rxjs';
import fr from './fr.json';

/** Langues embarquées dans le bundle : pas d'aller-retour réseau, fonctionne hors ligne. */
@Injectable({ providedIn: 'root' })
class InlineLoader implements TranslocoLoader {
  getTranslation(lang: string) {
    const all: Record<string, Translation> = { fr };
    return of(all[lang] ?? fr);
  }
}

export function provideI18n() {
  return [provideI18nCore(), provideAppInitializer(() => firstValueFrom(inject(TranslocoService).load('fr')))];
}

function provideI18nCore() {
  return provideTransloco({
    config: { availableLangs: ['fr', 'wo'], defaultLang: 'fr', fallbackLang: 'fr', reRenderOnLangChange: true, prodMode: !isDevMode(), missingHandler: { logMissingKey: true } },
    loader: InlineLoader,
  });
}

/** Libellé d'une valeur codée : `'removal' | label: r.reason` → « Clair (non fécondé) ». */
@Pipe({ name: 'label' })
export class LabelPipe implements PipeTransform {
  private readonly t = inject(TranslocoService);
  transform(group: string, code: string | null | undefined): string {
    if (!code) return '';
    const key = `${group}.${code}`;
    const v = this.t.translate(key);
    return v === key ? code : v;
  }
}

/** Fabrique de choix traduits pour les listes : `options('unit', ['KG', 'L'])`. À appeler dans un contexte d'injection. */
export function injectOptions() {
  const t = inject(TranslocoService);
  return <T extends string>(group: string, codes: readonly T[]) => codes.map((value) => ({ value, label: t.translate<string>(`${group}.${value}`) }));
}
