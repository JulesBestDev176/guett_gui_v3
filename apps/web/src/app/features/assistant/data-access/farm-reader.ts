import { Injectable, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { addDays } from '@guettgui/domain';
import { Api, ApiError } from '../../../core/api/api';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { language } from '../../../core/i18n/language';
import { Outbox } from '../../../core/offline/outbox';
import type { Farm } from './dialog';
import { PHRASES, plural, type SpokenLang } from './phrases';

const LANG_KEY = 'gg.assistant-lang';
const SPOKEN: SpokenLang[] = ['fr', 'wo', 'ar'];
/** Listes gardées dès l'ouverture : une saisie courante reste possible si le réseau tombe. */
const KEPT = ['/breeds', '/breeder-pools', '/rearing-lots', '/incubators', '/housings'];

/** L'élevage tel que l'assistant le lit : API, formats de l'élevage et phrases dans la langue choisie. */
@Injectable({ providedIn: 'root' })
export class FarmReader {
  private readonly api = inject(Api);
  private readonly qc = inject(QueryClient);
  private readonly fmt = inject(Format);
  private readonly session = inject(Session);
  private readonly outbox = inject(Outbox);
  private readonly t = inject(TranslocoService);

  readonly lang = signal<SpokenLang>(SPOKEN.find((l) => l === localStorage.getItem(LANG_KEY)) ?? language);

  constructor() {
    for (const lang of SPOKEN) this.t.setTranslation({ assistant: PHRASES[lang] }, lang, { merge: true, emitChange: false });
  }

  /** Libellés de l'application en arabe quand elle est affichée en français, et l'inverse. */
  private readonly labels = computed(() => (this.lang() === 'ar' ? 'ar' : 'fr'));

  setLang(lang: SpokenLang) {
    void firstValueFrom(this.t.load(lang === 'ar' ? 'ar' : 'fr'));
    this.lang.set(lang);
    localStorage.setItem(LANG_KEY, lang);
  }

  say(key: string, params: Record<string, string | number> = {}): string {
    return plural(this.t.translate<string>(`assistant.${key}`, params, this.lang()), params, this.lang());
  }

  readonly farm = computed<Farm>(() => {
    const me = this.session.me()?.user;
    const plan = this.session.farm()?.settings.vaccinationPlan ?? [];
    return {
      today: this.fmt.today(),
      me: me ? { id: me.id, name: me.fullName } : null,
      currency: this.fmt.currency(),
      firstVaccine: plan.slice().sort((a, b) => a.ageDays - b.ageDays)[0]?.vaccine,
      get: (path, params) => this.get(path, params),
      say: (key, params) => this.say(key, params),
      label: (group, code) => this.t.translate<string>(`${group}.${code}`, {}, this.labels()),
      money: (m) => this.fmt.money(m),
      number: (n) => this.fmt.number(n),
      day: (d) => this.day(d),
    };
  });

  keep() {
    if (this.outbox.online()) for (const path of KEPT) void this.get(path).catch(() => null);
    if (this.outbox.online()) void this.get('/batches', { open: true }).catch(() => null);
  }

  /** Chiffres à jour ; sans réseau, les derniers lus. */
  private async get<T>(path: string, params: Record<string, string | number | boolean> = {}): Promise<T> {
    const key = ['assistant', this.session.farm()?.id, path, params];
    try {
      const data = await this.api.get<T>(path, params);
      this.qc.setQueryData(key, data);
      return data;
    } catch (e) {
      const known = e instanceof ApiError && e.offline ? this.qc.getQueryData<T>(key) : undefined;
      if (known === undefined) throw e;
      return known;
    }
  }

  private day(date: string): string {
    if (this.lang() === language) return this.fmt.day(date);
    const today = this.fmt.today();
    const near = [[0, 'in.0'], [-1, 'yesterday'], [1, 'in.1']].find(([n]) => addDays(today, Number(n)) === date);
    return near ? this.say(String(near[1])) : date.split('-').reverse().join('/');
  }
}
