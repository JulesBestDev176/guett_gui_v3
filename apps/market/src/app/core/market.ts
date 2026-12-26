import { Injectable, inject, signal } from '@angular/core';
import type { MarketColor, MarketConfig } from '@guettgui/contracts';
import { dateLocale, formatMoney, money } from '@guettgui/domain';
import { TranslocoService } from '@jsverse/transloco';
import { Api } from './api';
import { Language } from './i18n';

export const COLORS: Record<MarketColor, string> = { lemon: '#d8f36a', sun: '#ffd95c', coral: '#ff9d7d', sky: '#b7dcff', rose: '#ffc9dc', mint: '#a8ebc4', sand: '#ece7da' };

/** Réglages publics du site (pays, devise, catégories, prix d'une annonce) et mise en forme qui en dépend. */
@Injectable({ providedIn: 'root' })
export class Market {
  private readonly api = inject(Api);
  private readonly language = inject(Language).current;
  private readonly texts = inject(TranslocoService);
  private readonly current = signal<MarketConfig | null>(null);
  readonly ready = this.current.asReadonly();
  readonly failed = signal(false);

  async load() {
    this.failed.set(false);
    try {
      const config = await this.api.get<MarketConfig>('/market/config');
      this.current.set({ ...config, categories: config.categories.map((c) => ({ ...c, label: this.label(c) })) });
    } catch {
      this.failed.set(true);
    }
  }

  /** Les pages ne s'affichent qu'une fois les réglages reçus. */
  get config(): MarketConfig {
    const c = this.current();
    if (!c) throw new Error('Réglages du site absents');
    return c;
  }

  private get dates() {
    return dateLocale(this.language, this.config.country.locale);
  }
  /** Publier ne coûte rien en ce moment. */
  get free() {
    return this.config.offers.every((o) => !o.amountMinor);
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
  /** Nom d'une catégorie dans la langue du site. */
  label(c: { label: string; labelAr: string }) {
    return (this.language === 'ar' && c.labelAr) || c.label;
  }
  /** Une région du pays, écrite dans la langue du site quand sa traduction existe. */
  region(name: string) {
    return this.texts.getTranslation(this.language)[`region.${name}`] ?? name;
  }
  /** « Mbour, Thiès » ; une ville qui porte le nom de sa région ne se répète pas. */
  place({ city, region }: { city: string; region: string }) {
    if (city.toLowerCase() === region.toLowerCase()) return this.region(region);
    return this.language === 'ar' ? `\u2068${city}\u2069، ${this.region(region)}` : `${city}, ${region}`;
  }
  get regions() {
    return this.config.regions.map((value) => ({ value, label: this.region(value) }));
  }
  category(code: string) {
    return this.config.categories.find((c) => c.code === code);
  }

  /** +221775550112 → 77 555 01 12 ; un numéro d'un autre pays garde son indicatif. */
  digits(e164: string) {
    const { phonePrefix } = this.config.country;
    const local = e164.startsWith(phonePrefix);
    const digits = local ? e164.slice(phonePrefix.length) : e164;
    return digits.replace(/(\d{3})(\d{2})(\d{2})$/, ' $1 $2 $3').trim();
  }
  /** Le même, à écrire dans une page : il se lit de gauche à droite, même au milieu d'une phrase en arabe. */
  phone(e164: string) {
    return this.language === 'ar' ? `\u2066${this.digits(e164)}\u2069` : this.digits(e164);
  }
  /** Montant abrégé, pour les étiquettes d'un graphique. */
  short(minor: number) {
    return new Intl.NumberFormat(this.config.country.locale, { notation: 'compact', maximumFractionDigits: 1 }).format(minor / 10 ** this.config.currency.minorUnits);
  }
  count(n: number) {
    return new Intl.NumberFormat(this.config.country.locale).format(n);
  }
  /** Numéro saisi → indicatif et chiffres, pour reconnaître celui qui a déjà reçu un code. */
  e164(typed: string) {
    const digits = typed.replace(/\D/g, '');
    return typed.trim().startsWith('+') ? `+${digits}` : this.config.country.phonePrefix + digits;
  }
  date(iso: string) {
    return new Intl.DateTimeFormat(this.dates, { day: 'numeric', month: 'short', timeZone: this.config.country.timezone }).format(new Date(iso));
  }
  /** Jour et heure du pays du site. */
  moment(iso: string) {
    return new Intl.DateTimeFormat(this.dates, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: this.config.country.timezone }).format(new Date(iso));
  }
  shortDay(d: string) {
    return new Intl.DateTimeFormat(this.dates, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
  }
  /** Jour local `AAAA-MM-JJ`, sans décalage de fuseau. */
  day(d: string) {
    return new Intl.DateTimeFormat(this.dates, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
  }
  month(yyyyMm: string) {
    return new Intl.DateTimeFormat(this.dates, { month: 'short', timeZone: 'UTC' }).format(new Date(`${yyyyMm}-01T00:00:00Z`));
  }
}

export const whatsapp = (e164: string, text = '') => `https://wa.me/${e164.replace(/\D/g, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
export const initials = (name: string) => name.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase();
