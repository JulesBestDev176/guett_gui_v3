import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import type { CountryProfile, Farm, FarmSettings } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { AuditMeta, Icon, PageHeader, SelectField, Sheet, StateView, Stepper, TextField } from '../../../shared/ui';
import { tr } from '../../../core/i18n/i18n';
import { serverText } from '../../../core/i18n/server-text';

/** Paramètres de l'élevage : profil pays (devise, fuseau) et règles réglables (ADR 0010, ADR 0012). */
@Component({
  selector: 'gg-farm-settings',
  imports: [AuditMeta, Icon, PageHeader, SelectField, Sheet, StateView, Stepper, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.farm')" />
    <div class="page !pb-40">
      @if (q.data(); as f) {
        <gg-text-field [label]="tr('common.farmName')" icon="house" fieldId="n" [(value)]="name" [maxlength]="120" />
        <gg-select-field class="mt-3" [label]="tr('pages.farm.currency')" icon="cash" fieldId="c" [options]="currencies()" [(value)]="currency" [disabled]="f.currencyLocked" />
        @if (f.currencyLocked) { <p class="hint mt-1.5 px-1">{{ tr('pages.farm.currencyHint') }}</p> }
        <gg-select-field class="mt-3" [label]="tr('pages.farm.timezone')" icon="clock" fieldId="tz" [options]="zones()" [(value)]="timezone" />

        <h2 class="section-title">{{ tr('common.eggs') }}</h2>
        <div class="card-flush">
          <div class="row"><span class="row-main"><span class="row-title block">{{ tr('pages.farm.eggLotDays') }}</span><span class="row-sub block">{{ tr('pages.farm.eggLotHint') }}</span></span><gg-stepper [(value)]="s.eggLotDays" [min]="1" [max]="31" [label]="tr('pages.farm.lotDays')" /></div>
          <div class="row"><span class="row-main"><span class="row-title block">{{ tr('pages.farm.maxAge') }}</span><span class="row-sub block">{{ tr('pages.farm.maxAgeHint') }}</span></span><gg-stepper [(value)]="s.hatchingMaxAgeDays" [min]="1" [max]="30" [label]="tr('pages.farm.maxAge')" /></div>
          <div class="row"><span class="row-main"><span class="row-title block">{{ tr('pages.farm.warnBefore') }}</span><span class="row-sub block">{{ tr('pages.farm.warnHint') }}</span></span><gg-stepper [(value)]="s.expiryWarningDays" [max]="30" [label]="tr('pages.farm.warnBefore')" /></div>
          <div class="row"><span class="row-main"><span class="row-title block">{{ tr('pages.farm.tableDays') }}</span><span class="row-sub block">{{ tr('pages.farm.tableHint') }}</span></span><gg-stepper [(value)]="s.tableEggMaxAgeDays" [min]="1" [max]="60" [label]="tr('pages.farm.tableDays')" /></div>
        </div>
        <h2 class="section-title">{{ tr('common.breeders') }}</h2>
        <div class="card-flush">
          <div class="row"><span class="row-main row-title">{{ tr('pages.farm.ratio') }}</span><gg-stepper [(value)]="s.femalesPerMaleTarget" [min]="1" [max]="30" [label]="tr('common.hensPerRooster')" /></div>
        </div>
        <h2 class="section-title">{{ tr('pages.farm.lotsAndForecasts') }}</h2>
        <div class="card-flush">
          <div class="row"><span class="row-main"><span class="row-title block">{{ tr('pages.farm.deathAlert') }}</span><span class="row-sub block">{{ tr('pages.farm.deathAlertHint') }}</span></span><gg-stepper [(value)]="s.dailyMortalityAlertPercent" [min]="1" [max]="100" [label]="tr('pages.farm.deathAlert')" /></div>
          <div class="row"><span class="row-main"><span class="row-title block">{{ tr('pages.farm.mortalityFrom') }}</span><span class="row-sub block">{{ tr('pages.farm.mortalityHint') }}</span></span><gg-stepper [(value)]="s.mortalityMinAgeDays" [max]="365" [label]="tr('pages.farm.minAge')" /></div>
          <div class="row"><span class="row-main"><span class="row-title block">{{ tr('pages.farm.fertility') }}</span><span class="row-sub block">{{ tr('pages.farm.fertilityHint') }}</span></span><gg-stepper [(value)]="s.defaultFertilityPercent" [min]="1" [max]="100" [label]="tr('pages.farm.fertility')" /></div>
          <div class="row"><span class="row-main"><span class="row-title block">{{ tr('pages.farm.hatchRate') }}</span><span class="row-sub block">{{ tr('pages.farm.fertilityHint') }}</span></span><gg-stepper [(value)]="s.defaultHatchPercent" [min]="1" [max]="100" [label]="tr('pages.farm.hatchRate')" /></div>
          <div class="row"><span class="row-main"><span class="row-title block">{{ tr('pages.farm.filling') }}</span><span class="row-sub block">{{ tr('pages.farm.fillingHint') }}</span></span><gg-stepper [(value)]="s.incubatorUtilisationPercent" [min]="10" [max]="100" [label]="tr('pages.farm.filling')" /></div>
        </div>
        <h2 class="section-title">{{ tr('pages.farm.vaccines') }}</h2>
        <p class="hint mb-2 px-1">{{ tr('pages.farm.vaccinesHint') }}</p>
        <div class="card-flush">
          @for (step of vaccinationPlan(); track $index; let i = $index) {
            <div class="row">
              <span class="tile"><gg-icon name="syringe" [size]="21" /></span>
              <span class="row-main"><span class="row-title block">{{ step.vaccine }}</span><span class="row-sub block">{{ tr('pages.farm.vaccineDay', { ageDays: step.ageDays }) }}</span></span>
              <button type="button" class="flex size-11 items-center justify-center rounded-full text-text" (click)="removeStep(i)" [attr.aria-label]="tr('pages.farm.removeVaccine', { vaccine: step.vaccine })"><gg-icon name="close" [size]="18" /></button>
            </div>
          } @empty { <p class="p-4 text-detail">{{ tr('pages.farm.noVaccine') }}</p> }
        </div>
        <button type="button" class="btn btn-outline mt-3 w-full" (click)="openStep()"><gg-icon name="plus" [size]="20" />{{ tr('pages.farm.addVaccine') }}</button>

        @if (s.eggLotDays() !== f.settings.eggLotDays) { <p class="alert alert-info mt-3">{{ tr('pages.farm.lotChange') }}</p> }
        <gg-audit-meta [meta]="f.meta" />
      } @else { <gg-state kind="loading" /> }
    </div>
    @if (q.data()) { <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!name().trim() || save.isPending()" (click)="submit()">{{ save.isPending() ? tr('common.saving') : tr('common.save') }}</button></div> }
    <gg-sheet [(open)]="adding" [title]="tr('pages.farm.addVaccine')">
      <gg-text-field [label]="tr('common.vaccineName')" icon="syringe" [(value)]="newVaccine" [maxlength]="120" />
      <div class="card-flush mt-3"><div class="row"><span class="row-main"><span class="row-title block">{{ tr('common.age') }}</span><span class="row-sub block">{{ tr('pages.farm.ageHint') }}</span></span><gg-stepper [(value)]="newAge" [max]="1000" [label]="tr('pages.farm.vaccineAge')" /></div></div>
      <button class="btn btn-primary mt-4" [disabled]="!newVaccine().trim()" (click)="addStep()">{{ tr('common.add') }}</button>
    </gg-sheet>
  `,
})
export class FarmSettingsPage {
  protected readonly tr = tr;
  private readonly session = inject(Session);
  protected readonly q = query<Farm>(() => ['farm'], () => '/farm');
  protected readonly countries = query<CountryProfile[]>(() => ['countries'], () => '/countries');
  protected readonly name = signal('');
  protected readonly currency = signal('');
  protected readonly timezone = signal('');
  protected readonly s = {
    eggLotDays: signal(7), hatchingMaxAgeDays: signal(7), expiryWarningDays: signal(2), tableEggMaxAgeDays: signal(21), femalesPerMaleTarget: signal(4),
    dailyMortalityAlertPercent: signal(3), mortalityMinAgeDays: signal(30), defaultFertilityPercent: signal(80), defaultHatchPercent: signal(80), incubatorUtilisationPercent: signal(85),
  };
  protected readonly vaccinationPlan = signal<Array<{ vaccine: string; ageDays: number }>>([]);
  protected readonly newVaccine = signal('');
  protected readonly newAge = signal(0);
  protected readonly adding = signal(false);
  protected readonly currencies = computed(() => [...new Set([...(this.countries.data() ?? []).map((c) => c.currency.code), ...(this.currency() ? [this.currency()] : [])])].map((c) => ({ value: c, label: c })));
  protected readonly zones = computed(() => (this.countries.data() ?? []).map((c) => ({ value: c.timezone, label: serverText(c.name) })));
  protected readonly save = command((api, body: unknown) => api.patch<Farm>('/farm', body, this.q.data()?.meta.version), { success: () => tr('pages.farm.done') });

  constructor() {
    effect(() => {
      const f = this.q.data();
      if (!f) return;
      this.name.set(f.name);
      this.currency.set(f.currency.code);
      this.timezone.set(f.timezone);
      for (const k of Object.keys(this.s) as Array<keyof typeof this.s>) this.s[k].set((f.settings[k as keyof FarmSettings] as number | undefined) ?? this.s[k]());
      this.vaccinationPlan.set([...(f.settings.vaccinationPlan ?? [])].sort((a, b) => a.ageDays - b.ageDays));
    });
  }

  openStep() {
    this.newVaccine.set('');
    this.newAge.set(0);
    this.adding.set(true);
  }

  addStep() {
    const v = this.newVaccine().trim();
    if (!v) return;
    this.vaccinationPlan.update((plan) => [...plan, { vaccine: v, ageDays: this.newAge() }].sort((a, b) => a.ageDays - b.ageDays));
    this.adding.set(false);
  }

  removeStep(i: number) {
    this.vaccinationPlan.update((plan) => plan.filter((_, idx) => idx !== i));
  }

  submit() {
    const f = this.q.data()!;
    const settings = { ...Object.fromEntries(Object.entries(this.s).map(([k, v]) => [k, v()])), vaccinationPlan: this.vaccinationPlan() };
    this.save.mutate(
      { name: this.name().trim(), timezone: this.timezone(), ...(f.currencyLocked || this.currency() === f.currency.code ? {} : { currencyCode: this.currency() }), settings },
      { onSuccess: () => void this.session.reload() },
    );
  }
}
