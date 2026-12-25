import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { CountryProfile, Farm, FarmSettings } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { AuditMeta, Icon, PageHeader, StateView, Stepper } from '../../../shared/ui';

/** Paramètres de l'élevage : profil pays (devise, fuseau) et règles réglables (ADR 0010, ADR 0012). */
@Component({
  selector: 'gg-farm-settings',
  imports: [FormsModule, AuditMeta, Icon, PageHeader, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Élevage" />
    <div class="page">
      @if (q.data(); as f) {
        <label class="label" for="n">Nom</label>
        <input id="n" class="field" [(ngModel)]="name" />
        <label class="label mt-4" for="c">Devise</label>
        <select id="c" class="field" [(ngModel)]="currency" [disabled]="f.currencyLocked">
          @for (c of currencies(); track c) { <option [value]="c">{{ c }}</option> }
        </select>
        @if (f.currencyLocked) { <p class="hint mt-1 px-1">La devise ne change plus après la première vente ou dépense.</p> }
        <label class="label mt-4" for="tz">Fuseau horaire</label>
        <select id="tz" class="field" [(ngModel)]="timezone">@for (c of countries.data(); track c.countryCode) { <option [value]="c.timezone">{{ c.name }} ({{ c.timezone }})</option> }</select>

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
        <h2 class="section-title">Plan de vaccination</h2>
        <p class="hint mb-2 px-1">Ces vaccins sont planifiés automatiquement à chaque nouveau lot, selon l’âge à l’éclosion.</p>
        <div class="card-flush">
          @for (step of vaccinationPlan(); track $index; let i = $index) {
            <div class="row !min-h-14">
              <span class="row-main">
                <span class="font-medium block">{{ step.vaccine }}</span>
                <span class="row-sub block">Jour {{ step.ageDays }} après l’éclosion</span>
              </span>
              <button type="button" (click)="removeStep(i)" aria-label="Supprimer">
                <gg-icon name="close" [size]="18" color="var(--color-detail)" />
              </button>
            </div>
          } @empty {
            <p class="p-4 text-detail">Aucun vaccin planifie</p>
          }
          <div class="row !min-h-14 gap-2">
            <input class="flex-1 bg-transparent text-[15px] outline-none placeholder:text-detail" [(ngModel)]="newVaccine" placeholder="Nom du vaccin..." />
            <input class="w-16 bg-transparent text-right text-[15px] outline-none placeholder:text-detail" [(ngModel)]="newAge" inputmode="numeric" placeholder="Jour" />
            <button type="button" [disabled]="!newVaccine.trim() || newAge < 0" (click)="addStep()" aria-label="Ajouter">
              <gg-icon name="plus" [size]="20" color="var(--color-accent)" />
            </button>
          </div>
        </div>

        @if (s.eggLotDays() !== f.settings.eggLotDays) { <p class="alert alert-info mt-3">Le lot d’œufs en cours se termine hier ; le nouveau découpage commence aujourd’hui.</p> }
        <gg-audit-meta [meta]="f.meta" />
        <button class="btn btn-primary mt-6 w-full" [disabled]="save.isPending()" (click)="submit()">
          {{ save.isPending() ? "Enregistrement\u2026" : "Enregistrer" }}
        </button>
        <!-- Espacement pour que le bouton reste au-dessus de la barre de navigation -->
        <div class="h-20" aria-hidden="true"></div>
      } @else { <gg-state kind="loading" /> }
    </div>
  `,
})
export class FarmSettingsPage {
  private readonly session = inject(Session);
  protected readonly q = query<Farm>(() => ['farm'], () => '/farm');
  protected readonly countries = query<CountryProfile[]>(() => ['countries'], () => '/countries');
  protected name = '';
  protected currency = '';
  protected timezone = '';
  protected readonly s = {
    eggLotDays: signal(7), hatchingMaxAgeDays: signal(7), expiryWarningDays: signal(2), tableEggMaxAgeDays: signal(21), femalesPerMaleTarget: signal(4),
    dailyMortalityAlertPercent: signal(3), mortalityMinAgeDays: signal(30), defaultFertilityPercent: signal(80), defaultHatchPercent: signal(80), incubatorUtilisationPercent: signal(85),
  };
  protected readonly vaccinationPlan = signal<Array<{ vaccine: string; ageDays: number }>>([]);
  protected newVaccine = '';
  protected newAge = 0;
  protected readonly currencies = () => [...new Set((this.countries.data() ?? []).map((c) => c.currency.code))];
  protected readonly save = command((api, body: unknown) => api.patch<Farm>('/farm', body, this.q.data()?.meta.version), { success: () => 'Paramètres enregistrés' });

  constructor() {
    effect(() => {
      const f = this.q.data();
      if (!f) return;
      this.name = f.name;
      this.currency = f.currency.code;
      this.timezone = f.timezone;
      for (const k of Object.keys(this.s) as Array<keyof typeof this.s>) this.s[k].set((f.settings[k as keyof FarmSettings] as number | undefined) ?? this.s[k]());
      this.vaccinationPlan.set([...(f.settings.vaccinationPlan ?? [])].sort((a, b) => a.ageDays - b.ageDays));
    });
  }

  addStep() {
    const v = this.newVaccine.trim();
    if (!v) return;
    this.vaccinationPlan.update((plan) => [...plan, { vaccine: v, ageDays: this.newAge }].sort((a, b) => a.ageDays - b.ageDays));
    this.newVaccine = '';
    this.newAge = 0;
  }

  removeStep(i: number) {
    this.vaccinationPlan.update((plan) => plan.filter((_, idx) => idx !== i));
  }

  submit() {
    const f = this.q.data()!;
    const settings = { ...Object.fromEntries(Object.entries(this.s).map(([k, v]) => [k, v()])), vaccinationPlan: this.vaccinationPlan() };
    this.save.mutate(
      { name: this.name.trim(), timezone: this.timezone, ...(f.currencyLocked || this.currency === f.currency.code ? {} : { currencyCode: this.currency }), settings },
      { onSuccess: () => void this.session.reload() },
    );
  }
}
