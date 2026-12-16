import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { HealthEpisode } from '@guettgui/contracts';
import { TranslocoService } from '@jsverse/transloco';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { AuditMeta, Icon, PageHeader, Sheet, StateView, type Option } from '../../../shared/ui';

@Component({
  selector: 'gg-episode',
  imports: [FormsModule, AuditMeta, Icon, PageHeader, Sheet, StateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.target?.label ?? 'Santé'" />
    <div class="page">
      @if (q.data(); as e) {
        @if (e.severe && e.status === 'ONGOING') { <p class="alert alert-bad mb-3"><gg-icon name="phone" [size]="20" />Signes graves : appelez un vétérinaire.</p> }
        <div class="card">
          <p class="font-medium">{{ e.status === 'ONGOING' ? 'En cours' : 'Terminé' }} · depuis {{ fmt.day(e.startedOn, { relative: false }) }}</p>
          <div class="mt-3 flex flex-wrap gap-2">@for (s of e.symptoms; track s) { <span class="badge">{{ s }}</span> }</div>
          <dl class="dl mt-4">
            <dt>Piste</dt><dd>{{ e.suspicion ?? '—' }}</dd>
            <dt>Diagnostic</dt><dd>{{ e.diagnosis ?? '—' }}</dd>
            <dt>Morts pendant l'épisode</dt><dd>{{ e.deaths }}</dd>
          </dl>
        </div>
        <h2 class="section-title">Traitements</h2>
        <div class="card-flush">
          @for (t of e.treatments; track t.id) {
            <div class="row !min-h-16 text-[15px]"><gg-icon name="syringe" /><span class="row-main"><span class="block font-medium">{{ t.productName }}</span><span class="row-sub block">{{ t.dose }} · conseil : {{ 'advice' | label: t.adviceSource }}{{ t.durationDays ? ' · ' + t.durationDays + ' j' : '' }}{{ t.withdrawalDays ? ' · attente ' + t.withdrawalDays + ' j avant vente' : '' }}</span><span class="row-sub block">{{ fmt.day(t.date) }} · par {{ t.by.name }}</span></span></div>
          } @empty { <p class="p-4 text-detail">Aucun traitement noté</p> }
        </div>
        @if (session.canWrite() && e.status === 'ONGOING') {
          <div class="mt-4 flex flex-col gap-2">
            <button class="btn btn-outline w-full" (click)="sheet.set('treat')">Noter un traitement</button>
            <button class="btn btn-outline w-full" (click)="sheet.set('close')">Episode fini</button>
          </div>
        }
        <gg-audit-meta [meta]="e.meta" verb="Signalé" />
      } @else { <gg-state kind="loading" /> }
    </div>
    <gg-sheet [open]="sheet() !== null" (openChange)="!$event && sheet.set(null)" [title]="sheetTitle()">
      @if (sheet() === 'treat') {
        <input class="field" placeholder="Produit" [(ngModel)]="product" aria-label="Produit" />
        <input class="field mt-3" placeholder="Dose, telle que prescrite" [(ngModel)]="dose" aria-label="Dose" />
        <select class="field mt-3" [ngModel]="source()" (ngModelChange)="source.set($event)" aria-label="Conseille par">
          @for (s of sources; track s.value) { <option [value]="s.value">{{ s.label }}</option> }
        </select>
        <div class="mt-3 grid grid-cols-2 gap-3">
          <input class="field" inputmode="numeric" placeholder="Durée (jours)" [(ngModel)]="duration" aria-label="Durée en jours" />
          <input class="field" inputmode="numeric" placeholder="Attente avant vente (j)" [(ngModel)]="withdrawal" aria-label="Délai d'attente en jours" />
        </div>
        <button class="btn btn-primary mt-4" [disabled]="!product.trim() || !dose.trim() || !source()" (click)="treat()">Enregistrer</button>
      } @else {
        <input class="field" placeholder="Diagnostic (si connu)" [(ngModel)]="diagnosis" aria-label="Diagnostic" />
        <button class="btn btn-primary mt-4" (click)="close()">Clore</button>
      }
    </gg-sheet>
  `,
})
export class EpisodePage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  private readonly t = inject(TranslocoService);
  readonly id = input.required<string>();
  protected readonly q = query<HealthEpisode>(() => ['episode', this.id()], () => `/health/episodes/${this.id()}`);
  protected readonly sheet = signal<'treat' | 'close' | null>(null);
  protected product = '';
  protected dose = '';
  protected duration = '';
  protected withdrawal = '';
  protected diagnosis = '';
  protected readonly source = signal<string | null>('VETERINARIAN');
  protected readonly sources: Option<string>[] = ['VETERINARIAN', 'PACKAGE_LEAFLET', 'VALIDATED_PROTOCOL', 'INTERNAL_EXPERIENCE'].map((s) => ({ value: s, label: this.t.translate(`advice.${s}`) }));
  private readonly act = command((api, x: { path: string; body: object }) => api.post(`/health/episodes/${this.id()}/${x.path}`, x.body), { success: () => 'Enregistré' });

  sheetTitle() { return this.sheet() === 'treat' ? 'Traitement' : "Clore l\u2019\u00e9pisode"; }

  treat() {
    this.act.mutate({ path: 'treatments', body: { date: this.fmt.today(), productName: this.product.trim(), dose: this.dose.trim(), adviceSource: this.source(), durationDays: +this.duration || undefined, withdrawalDays: this.withdrawal === '' ? undefined : +this.withdrawal } }, { onSuccess: () => this.sheet.set(null) });
  }
  close() {
    this.act.mutate({ path: 'close', body: { date: this.fmt.today(), diagnosis: this.diagnosis.trim() || undefined } }, { onSuccess: () => this.sheet.set(null) });
  }
}
