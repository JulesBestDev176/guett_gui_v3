import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, model, signal, viewChild } from '@angular/core';
import { addDays, type LocalDate } from '@guettgui/domain';
import { Format } from '../../core/format/format';
import { allowed, maskDate, monthGrid, parseTyped, shiftMonth } from './calendar';
import { Icon } from './icon';
import { Sheet } from './sheet';
import { tr } from '../../core/i18n/i18n';

let nextId = 0;

/**
 * Champ date de toutes les saisies : raccourcis, jours à toucher ou date écrite.
 * Les bornes `min` et `max` disent ce qui est permis (rien dans le futur pour une saisie passée).
 */
@Component({
  selector: 'gg-date-field',
  imports: [Icon, Sheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <button type="button" class="fieldbox" [attr.id]="fieldId()" aria-haspopup="dialog" [attr.data-date]="value()" [attr.aria-label]="label() + ' : ' + text()" [disabled]="disabled()" (click)="show()">
      <span class="tile" [class.!size-[34px]]="compact()"><gg-icon name="calendar" [size]="20" /></span>
      <span class="min-w-0 flex-1">
        <span class="block truncate text-[12.5px] font-medium leading-tight text-text">{{ label() }}</span>
        <span class="block truncate text-[16px] font-semibold leading-snug" [class.!font-medium]="!value()" [class.text-text]="!value()">{{ text() }}</span>
      </span>
      @if (!compact()) { <gg-icon name="chevron" [size]="18" class="me-2" color="var(--color-dash)" /> }
    </button>

    <gg-sheet [(open)]="open" [title]="label()">
      <div class="flex flex-wrap gap-2">
        @for (s of shortcuts(); track s.date) {
          <button type="button" class="chip" [attr.aria-pressed]="s.date === picked()" (click)="choose(s.date)">{{ s.label }}</button>
        }
      </div>
      <div class="mb-2 mt-4 flex items-center justify-between">
        <button type="button" class="round-btn" [attr.aria-label]="tr('common.previousMonth')" [disabled]="!canGo(-1)" (click)="go(-1)"><gg-icon name="back" [size]="20" [stroke]="2.1" /></button>
        <b class="text-[17px] first-letter:uppercase" aria-live="polite">{{ monthName() }}</b>
        <button type="button" class="round-btn" [attr.aria-label]="tr('common.nextMonth')" [disabled]="!canGo(1)" (click)="go(1)"><gg-icon name="chevron" [size]="20" [stroke]="2.1" /></button>
      </div>
      <div class="grid grid-cols-7 justify-items-center text-[12.5px] text-text" aria-hidden="true">
        @for (d of weekdays(); track $index) { <span class="py-1">{{ d }}</span> }
      </div>
      <div class="grid grid-cols-7 justify-items-center" role="group" [attr.aria-label]="monthName()">
        @for (b of blanks(); track $index) { <span></span> }
        @for (d of grid().days; track d.date) {
          <button type="button" class="day" [class.today]="d.date === fmt.today()" [disabled]="d.disabled" [attr.aria-pressed]="d.date === picked()" [attr.aria-label]="full(d.date)" (click)="pick(d.date)">{{ d.day }}</button>
        }
      </div>
      <div class="mt-3 flex h-14 items-center justify-between gap-3 rounded-[18px] border-[1.5px] border-line-strong ps-[18px] pe-2 text-[14.5px] text-text focus-within:border-brand">
        <label [attr.for]="fieldId() + '-typed'">{{ tr('pages.dateField.typeIt') }}</label>
        <input #typed [id]="fieldId() + '-typed'" class="h-10 w-[128px] rounded-xl border-0 bg-brand-tint px-2 text-center text-[16px] font-bold text-ink outline-none" inputmode="numeric" autocomplete="off" maxlength="10" [placeholder]="tr('pages.dateField.format')"
          [value]="typedText()" [attr.aria-invalid]="!!fault()" [attr.aria-describedby]="fieldId() + '-fault'" (input)="write($event)" />
      </div>
      <p class="error-text" [id]="fieldId() + '-fault'" role="alert">{{ fault() }}</p>
      <button type="button" class="btn btn-primary mt-3" [disabled]="!ready()" (click)="choose(picked())">{{ picked() ? tr('pages.dateField.choose', { picked: short(picked()) }) : tr('pages.dateField.chooseDay') }}</button>
      @if (optional() && value()) { <button type="button" class="btn btn-ghost mt-1 w-full" (click)="choose('')">{{ tr('pages.dateField.noDate') }}</button> }
    </gg-sheet>
  `,
  styles: `
    .round-btn { display: flex; align-items: center; justify-content: center; width: 46px; height: 46px; border: 1.5px solid var(--color-line-strong); border-radius: 50%; background: #fff; color: var(--color-brand-text); }
    .round-btn:disabled { opacity: 0.35; }
    .day { position: relative; width: 42px; height: 46px; padding: 4px 0 0; border: 0; border-radius: 50% / 60% 60% 40% 40%; background: transparent; color: var(--color-ink); font-size: 15.5px; font-weight: 600; }
    .day:hover:not(:disabled) { background: var(--color-brand-tint); }
    .day:disabled { color: #a9b5ae; font-weight: 500; }
    .day.today::after { content: ''; position: absolute; left: 18px; bottom: 5px; width: 6px; height: 6px; border-radius: 50%; background: var(--color-now); }
    .day[aria-pressed='true'] { background: var(--color-deep); color: #fff; }
  `,
})
export class DateField {
  protected readonly tr = tr;
  protected readonly fmt = inject(Format);
  readonly value = model<string>('');
  readonly label = input(tr('common.date'));
  readonly min = input<string | null>(null);
  readonly max = input<string | null>(null);
  readonly optional = input(false);
  readonly disabled = input(false);
  /** Deux dates côte à côte : sans flèche, pictogramme plus petit. */
  readonly compact = input(false);
  readonly fieldId = input(`date-${++nextId}`);

  protected readonly open = signal(false);
  protected readonly picked = signal('');
  protected readonly month = signal('');
  protected readonly typedText = signal('');
  protected readonly fault = signal('');
  private readonly typed = viewChild<ElementRef<HTMLInputElement>>('typed');

  protected readonly text = computed(() => {
    const v = this.value();
    if (!v) return this.optional() ? tr('common.optional') : tr('pages.dateField.toChoose');
    const near = this.fmt.day(v);
    return !this.compact() && /^(Aujourd|Hier|Demain)/.test(near) ? `${near}, ${this.short(v)}` : this.short(v);
  });
  protected readonly grid = computed(() => monthGrid(this.month() || this.fmt.today().slice(0, 7), this.min(), this.max()));
  protected readonly blanks = computed(() => Array.from({ length: this.grid().blanks }));
  protected readonly monthName = computed(() => new Intl.DateTimeFormat(this.fmt.dateLocale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${this.month() || this.fmt.today().slice(0, 7)}-15T12:00:00Z`)));
  /** Initiales des jours, du lundi au dimanche (le 4 janvier 2027 est un lundi). */
  protected readonly weekdays = computed(() => Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(this.fmt.dateLocale(), { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2027, 0, 4 + i, 12))).replace('.', '')));
  protected readonly shortcuts = computed(() => {
    const today = this.fmt.today();
    const future = [[tr('common.today'), 0], [tr('common.tomorrow'), 1], [tr('pages.dateField.in7'), 7], [tr('pages.dateField.in15'), 15]] as const;
    const past = [[tr('common.today'), 0], [tr('common.yesterday'), -1], [tr('pages.dateField.beforeYesterday'), -2]] as const;
    return (this.max() && this.max()! <= today ? past : future)
      .map(([label, n]) => ({ label, date: addDays(today, n) as string }))
      .filter((s) => allowed(s.date, this.min(), this.max()));
  });
  protected readonly ready = computed(() => !!this.picked() && !this.fault() && allowed(this.picked(), this.min(), this.max()));

  protected show() {
    const start = this.value();
    this.setPicked(start);
    this.month.set((start || this.fmt.today()).slice(0, 7));
    this.open.set(true);
  }

  protected pick(date: string) {
    this.setPicked(date);
  }

  protected choose(date: string) {
    this.value.set(date);
    this.open.set(false);
  }

  protected go(by: number) {
    this.month.update((m) => shiftMonth(m, by));
  }

  protected canGo(by: number): boolean {
    const m = this.month();
    return by < 0 ? !this.min() || m > this.min()!.slice(0, 7) : !this.max() || m < this.max()!.slice(0, 7);
  }

  protected write(e: Event) {
    const el = e.target as HTMLInputElement;
    if ((e as InputEvent).inputType !== 'deleteContentBackward') el.value = maskDate(el.value);
    this.typedText.set(el.value);
    const date = parseTyped(el.value);
    if (date === null) {
      this.picked.set('');
      this.fault.set('');
    } else if (date === 'invalid') this.fault.set(tr('pages.dateField.notReal'));
    else if (!allowed(date, this.min(), this.max())) {
      this.fault.set(this.max() && date > this.max()! ? (this.max() === this.fmt.today() ? tr('pages.dateField.future') : tr('pages.dateField.atLatest', { short: this.short(this.max()!) })) : tr('pages.dateField.atEarliest', { short: this.short(this.min()!) }));
    } else {
      this.fault.set('');
      this.picked.set(date);
      this.month.set(date.slice(0, 7));
    }
  }

  /** « 25 déc. », avec l'année si ce n'est pas la nôtre. */
  protected short(date: string): string {
    const year = date.slice(0, 4) === this.fmt.today().slice(0, 4) ? undefined : 'numeric';
    return new Intl.DateTimeFormat(this.fmt.dateLocale(), { day: 'numeric', month: 'short', year, timeZone: 'UTC' }).format(new Date(`${date as LocalDate}T12:00:00Z`));
  }

  protected full(date: string): string {
    return new Intl.DateTimeFormat(this.fmt.dateLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
  }

  private setPicked(date: string) {
    this.picked.set(date);
    this.fault.set('');
    const text = date ? date.split('-').reverse().join('/') : '';
    this.typedText.set(text);
    const el = this.typed()?.nativeElement;
    if (el) el.value = text;
  }
}
