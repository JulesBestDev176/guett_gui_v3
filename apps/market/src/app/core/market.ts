import { Injectable, inject, signal } from '@angular/core';
import type { MarketColor, MarketConfig } from '@guettgui/contracts';
import { formatMoney, money } from '@guettgui/domain';
import { Api } from './api';

export const COLORS: Record<MarketColor, string> = { lemon: '#d8f36a', sun: '#ffd95c', coral: '#ff9d7d', sky: '#b7dcff', rose: '#ffc9dc', mint: '#a8ebc4', sand: '#ece7da' };

/** Réglages publics de la place de marché (pays, devise, rayons) et mise en forme qui en dépend. */
@Injectable({ providedIn: 'root' })
export class Market {
  private readonly api = inject(Api);
  private readonly current = signal<MarketConfig | null>(null);
  readonly ready = this.current.asReadonly();
  readonly failed = signal(false);

  async load() {
    this.failed.set(false);
    try {
      this.current.set(await this.api.get<MarketConfig>('/market/config'));
    } catch {
      this.failed.set(true);
    }
  }

  /** Les pages ne s'affichent qu'une fois les réglages reçus. */
  get config(): MarketConfig {
    const c = this.current();
    if (!c) throw new Error('Réglages de la boutique absents');
    return c;
  }

  money(minor: number) {
    const { currency, country } = this.config;
    return formatMoney(money(minor, currency.code), country.locale, currency);
  }
  /** Montant saisi en unité courante ↔ plus petite unité de la devise. */
  toMinor(text: string) {
    const n = Number(text.replace(/\s/g, '').replace(',', '.'));
    return text.trim() && Number.isFinite(n) ? Math.round(n * 10 ** this.config.currency.minorUnits) : NaN;
  }
  toMajor(minor: number) {
    return String(minor / 10 ** this.config.currency.minorUnits);
  }
  category(code: string) {
    return this.config.categories.find((c) => c.code === code);
  }

  /** +221775550112 → 77 555 01 12 ; un numéro d'un autre pays garde son indicatif. */
  phone(e164: string) {
    const { phonePrefix } = this.config.country;
    const local = e164.startsWith(phonePrefix);
    const digits = local ? e164.slice(phonePrefix.length) : e164;
    return digits.replace(/(\d{3})(\d{2})(\d{2})$/, ' $1 $2 $3').trim();
  }
  /** Montant abrégé, pour les étiquettes d'un graphique. */
  short(minor: number) {
    return new Intl.NumberFormat(this.config.country.locale, { notation: 'compact', maximumFractionDigits: 1 }).format(minor / 10 ** this.config.currency.minorUnits);
  }
  date(iso: string) {
    return new Intl.DateTimeFormat(this.config.country.locale, { day: 'numeric', month: 'short' }).format(new Date(iso));
  }
  year(iso: string) {
    return new Date(iso).getFullYear();
  }
  month(yyyyMm: string) {
    return new Intl.DateTimeFormat(this.config.country.locale, { month: 'short', timeZone: 'UTC' }).format(new Date(`${yyyyMm}-01T00:00:00Z`));
  }
  decimal(n: number) {
    return new Intl.NumberFormat(this.config.country.locale, { maximumFractionDigits: 1 }).format(n);
  }
}

export const whatsapp = (e164: string) => `https://wa.me/${e164.replace(/\D/g, '')}`;
export const initials = (name: string) => name.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase();
