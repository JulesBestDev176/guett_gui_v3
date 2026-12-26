import { Injectable, computed, inject } from '@angular/core';
import { formatMoney, localDateOf, type LocalDate } from '@guettgui/domain';
import { Session } from '../auth/session';
import { CLOCK } from '../time/clock';

/** Formats selon le profil pays de l'élevage (ADR 0012) : devise, langue, fuseau. */
@Injectable({ providedIn: 'root' })
export class Format {
  private readonly session = inject(Session);
  private readonly clock = inject(CLOCK);
  readonly locale = computed(() => this.session.farm()?.locale ?? navigator.language);
  readonly timezone = computed(() => this.session.farm()?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  readonly currency = computed(() => this.session.farm()?.currency ?? { code: '', minorUnits: 0, displaySymbol: '' });

  today(): LocalDate {
    return localDateOf(this.clock.now(), this.timezone());
  }

  money(amountMinor: number | null | undefined): string {
    if (amountMinor === null || amountMinor === undefined) return '—';
    return formatMoney({ amountMinor, currency: this.currency().code }, this.locale(), this.currency());
  }

  /** Montant sans symbole, pour les tuiles (« 12 500 »). */
  amount(amountMinor: number): string {
    const c = this.currency();
    return new Intl.NumberFormat(this.locale(), { minimumFractionDigits: c.minorUnits, maximumFractionDigits: c.minorUnits }).format(amountMinor / 10 ** c.minorUnits);
  }

  /** Jour local de l'élevage d'un instant ISO. */
  dateOf(iso: string): LocalDate {
    return localDateOf(new Date(iso), this.timezone());
  }

  /** Texte saisi → plus petite unité de la devise ; `null` si ce n'est pas un montant valide. */
  parseMoney(text: string): number | null {
    const digits = this.currency().minorUnits;
    const match = /^(\d+)(?:[,.](\d+))?$/.exec(text.replace(/\s/g, ''));
    if (!match || (match[2]?.length ?? 0) > digits) return null;
    const minor = Number(match[1] + (match[2] ?? '').padEnd(digits, '0'));
    return Number.isSafeInteger(minor) && minor <= 2147483647 ? minor : null;
  }

  /** Nombre dans la langue de l'élevage ; `decimals` fixe le nombre maximal de décimales affichées. */
  number(n: number, decimals?: number): string {
    return new Intl.NumberFormat(this.locale(), decimals === undefined ? undefined : { maximumFractionDigits: decimals }).format(n);
  }

  percent(v: number | null): string {
    if (v === null) return '—';
    return new Intl.NumberFormat(this.locale(), { style: 'percent', maximumFractionDigits: 0 }).format(v);
  }

  /** « Samedi 12 déc. » ; « Aujourd'hui » / « Hier » / « Demain » si proche. */
  day(d: LocalDate | string, opts: { relative?: boolean; weekday?: boolean } = { relative: true }): string {
    const date = d.slice(0, 10) as LocalDate;
    if (opts.relative !== false) {
      const t = this.today();
      const diff = (Date.parse(date) - Date.parse(t)) / 86400000;
      if (diff === 0) return 'Aujourd’hui';
      if (diff === -1) return 'Hier';
      if (diff === 1) return 'Demain';
    }
    const s = new Intl.DateTimeFormat(this.locale(), { weekday: opts.weekday ? 'long' : undefined, day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /** Heure locale de l'élevage pour un instant ISO (« 13:02 »). */
  time(iso: string): string {
    return new Intl.DateTimeFormat(this.locale(), { hour: '2-digit', minute: '2-digit', timeZone: this.timezone() }).format(new Date(iso));
  }

  /** « à 13:02 » aujourd'hui, sinon « hier à 13:02 », sinon « le 3 déc. ». */
  when(iso: string): string {
    const d = localDateOf(new Date(iso), this.timezone());
    const rel = this.day(d);
    if (rel === 'Aujourd’hui') return this.time(iso);
    if (rel === 'Hier') return `hier ${this.time(iso)}`;
    return `le ${this.day(d, { relative: false })}`;
  }
}
