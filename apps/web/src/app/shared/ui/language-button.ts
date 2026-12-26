import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LANGUAGES, LANGUAGE_NAMES, language, useLanguage } from '../../core/i18n/language';

/** Passe à l'autre langue. Le nom est écrit dans cette langue : on le reconnaît sans lire celle de l'écran. */
@Component({
  selector: 'gg-language',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block shrink-0' },
  template: `
    @for (l of others; track l) {
      <button type="button" class="min-h-[46px] rounded-full border-[1.5px] border-line-strong bg-white px-4 text-[15px] font-bold text-brand-text hover:bg-brand-tint" [lang]="l" (click)="use(l)">{{ names[l] }}</button>
    }
  `,
})
export class LanguageButton {
  protected readonly others = LANGUAGES.filter((l) => l !== language);
  protected readonly names = LANGUAGE_NAMES;
  protected readonly use = useLanguage;
}
