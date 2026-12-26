import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import type { CountryProfile, Farm, FarmSettings } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { AuditMeta, Icon, PageHeader, SelectField, Sheet, StateView, Stepper, TextField } from '../../../shared/ui';

/** Paramètres de l'élevage : profil pays (devise, fuseau) et règles réglables (ADR 0010, ADR 0012). */
@Component({
  selector: 'gg-farm-settings',
  imports: [AuditMeta, Icon, PageHeader, SelectField, Sheet, StateView, Stepper, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Élevage" />
    <div class="page !pb-40">
      @if (q.data(); as f) {
        <gg-text-field label="Nom de l’élevage" icon="house" fieldId="n" [(value)]="name" [maxlength]="120" />
        <gg-select-field class="mt-3" label="Devise" icon="cash" fieldId="c" [options]="currencies()" [(value)]="currency" [disabled]="f.currencyLocked" />
        @if (f.currencyLocked) { <p class="hint mt-1.5 px-1">La devise ne change plus après la première vente ou dépense.</p> }
        <gg-select-field class="mt-3" label="Heure locale" icon="clock" fieldId="tz" [options]="zones()" [(value)]="timezone" />

        <h2 class="section-title">Œufs</h2>
        <div class="card-flush">
          <div class="row"><span class="row-main"><span class="row-title block">Durée d’un lot d’œufs</span><span class="row-sub block">jours regroupés sous un même code</span></span><gg-stepper [(value)]="s.eggLotDays" [min]="1" [max]="31" label="Durée d’un lot" /></div>
          <div class="row"><span class="row-main"><span class="row-title block">Âge maximum pour couver</span><span class="row-sub block">en jours après la ponte</span></span><gg-stepper [(value)]="s.hatchingMaxAgeDays" [min]="1" [max]="30" label="Âge maximum pour couver" /></div>
          <div class="row"><span class="row-main"><span class="row-title block">Prévenir avant</span><span class="row-sub block">jours avant d’être trop vieux</span></span><gg-stepper [(value)]="s.expiryWarningDays" [max]="30" label="Prévenir avant" /></div>
          <div class="row"><span class="row-main"><span class="row-title block">Œufs à manger gardés</span><span class="row-sub block">jours au plus</span></span><gg-stepper [(value)]="s.tableEggMaxAgeDays" [min]="1" [max]="60" label="Œufs à manger gardés" /></div>
        </div>
        <h2 class="section-title">Reproducteurs</h2>
        <div class="card-flush">
          <div class="row"><span class="row-main row-title">Poules par coq (cible)</span><gg-stepper [(value)]="s.femalesPerMaleTarget" [min]="1" [max]="30" label="Poules par coq" /></div>
        </div>
        <h2 class="section-title">Lots et prévisions</h2>
        <div class="card-flush">
          <div class="row"><span class="row-main"><span class="row-title block">Alerte mortalité</span><span class="row-sub block">% de décès dans la journée</span></span><gg-stepper [(value)]="s.dailyMortalityAlertPercent" [min]="1" [max]="100" label="Alerte mortalité" /></div>
          <div class="row"><span class="row-main"><span class="row-title block">Taux de mortalité affiché</span><span class="row-sub block">à partir de l’âge (jours)</span></span><gg-stepper [(value)]="s.mortalityMinAgeDays" [max]="365" label="Âge minimum" /></div>
          <div class="row"><span class="row-main"><span class="row-title block">Fécondité supposée</span><span class="row-sub block">% tant qu’il manque d’historique</span></span><gg-stepper [(value)]="s.defaultFertilityPercent" [min]="1" [max]="100" label="Fécondité supposée" /></div>
          <div class="row"><span class="row-main"><span class="row-title block">Éclosion supposée</span><span class="row-sub block">% tant qu’il manque d’historique</span></span><gg-stepper [(value)]="s.defaultHatchPercent" [min]="1" [max]="100" label="Éclosion supposée" /></div>
          <div class="row"><span class="row-main"><span class="row-title block">Remplissage visé</span><span class="row-sub block">% des places de couveuse</span></span><gg-stepper [(value)]="s.incubatorUtilisationPercent" [min]="10" [max]="100" label="Remplissage visé" /></div>
        </div>
        <h2 class="section-title">Vaccins prévus</h2>
        <p class="hint mb-2 px-1">Ajoutés tout seuls à chaque nouveau lot, selon l’âge.</p>
        <div class="card-flush">
          @for (step of vaccinationPlan(); track $index; let i = $index) {
            <div class="row">
              <span class="tile"><gg-icon name="syringe" [size]="21" /></span>
              <span class="row-main"><span class="row-title block">{{ step.vaccine }}</span><span class="row-sub block">Jour {{ step.ageDays }} après l’éclosion</span></span>
              <button type="button" class="flex size-11 items-center justify-center rounded-full text-text" (click)="removeStep(i)" [attr.aria-label]="'Retirer ' + step.vaccine"><gg-icon name="close" [size]="18" /></button>
            </div>
          } @empty { <p class="p-4 text-detail">Aucun vaccin prévu</p> }
        </div>
        <button type="button" class="btn btn-outline mt-3 w-full" (click)="openStep()"><gg-icon name="plus" [size]="20" />Ajouter un vaccin</button>

        @if (s.eggLotDays() !== f.settings.eggLotDays) { <p class="alert alert-info mt-3">Le lot d’œufs en cours se termine hier ; le nouveau découpage commence aujourd’hui.</p> }
        <gg-audit-meta [meta]="f.meta" />
      } @else { <gg-state kind="loading" /> }
    </div>
    @if (q.data()) { <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!name().trim() || save.isPending()" (click)="submit()">{{ save.isPending() ? 'Enregistrement…' : 'Enregistrer' }}</button></div> }
    <gg-sheet [(open)]="adding" title="Ajouter un vaccin">
      <gg-text-field label="Nom du vaccin" icon="syringe" [(value)]="newVaccine" [maxlength]="120" />
      <div class="card-flush mt-3"><div class="row"><span class="row-main"><span class="row-title block">Âge</span><span class="row-sub block">en jours après l’éclosion</span></span><gg-stepper [(value)]="newAge" [max]="1000" label="Âge du vaccin" /></div></div>
      <button class="btn btn-primary mt-4" [disabled]="!newVaccine().trim()" (click)="addStep()">Ajouter</button>
    </gg-sheet>
  `,
})
export class FarmSettingsPage {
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
  protected readonly zones = computed(() => (this.countries.data() ?? []).map((c) => ({ value: c.timezone, label: c.name })));
  protected readonly save = command((api, body: unknown) => api.patch<Farm>('/farm', body, this.q.data()?.meta.version), { success: () => 'Paramètres enregistrés' });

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
