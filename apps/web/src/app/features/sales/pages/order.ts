import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { Order } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { AuditMeta, Icon, PageHeader, Segmented, Sheet, StateView, Stepper, type Option } from '../../../shared/ui';
import { methodsQuery, whatsappLink } from '../data-access/sales';

@Component({
  selector: 'gg-order',
  imports: [FormsModule, RouterLink, AuditMeta, Icon, PageHeader, Segmented, Sheet, StateView, Stepper, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.code ?? 'Commande'" />
    <div class="page !pb-40">
      @if (q.data(); as o) {
        <div class="card">
          <div class="flex items-start justify-between gap-3">
            <a [routerLink]="['/clients', o.customerId]" class="min-w-0"><h2 class="truncate text-[20px] font-semibold">{{ o.customerName }}</h2><p class="text-text">{{ o.customerPhone ?? '' }}</p></a>
            <span class="badge" [class.badge-bad]="o.isLate" [class.badge-good]="o.status === 'DELIVERED'">{{ o.isLate ? 'En retard' : ('order' | label: o.status) }}</span>
          </div>
          <p class="mt-2 text-[15px] text-text">Pour {{ fmt.day(o.wantedOn) }} · prise par {{ o.takenBy.name }}</p>
          @if (o.customerPhone) {
            <div class="mt-3 flex gap-2">
              <a class="btn btn-outline flex-1" [href]="'tel:' + o.customerPhone"><gg-icon name="phone" [size]="20" />Appeler</a>
              <a class="btn btn-outline flex-1" [href]="wa()" target="_blank" rel="noopener"><gg-icon name="share" [size]="20" />WhatsApp</a>
            </div>
          }
        </div>

        <h2 class="section-title">Articles</h2>
        <div class="card-flush">
          @for (l of o.lines; track l.id) {
            <div class="row">
              <span class="row-main"><span class="row-title block">{{ l.quantity }} × {{ l.label }}</span>
                <span class="row-sub block">{{ fmt.money(l.unitPriceMinor) }} pièce{{ l.delivered ? ' · ' + l.delivered + ' livrés' : '' }}{{ l.reservedOn?.kind === 'WAITLIST' ? ' · liste d’attente' : l.reservedOn?.kind === 'BATCH' ? ' · sur une éclosion à venir' : '' }}</span></span>
              <b class="tnum">{{ fmt.money(l.quantity * l.unitPriceMinor) }}</b>
            </div>
          }
        </div>
        <div class="card mt-3"><dl class="dl"><dt>Total</dt><dd>{{ fmt.money(o.totalMinor) }}</dd><dt>Payé</dt><dd class="text-good">{{ fmt.money(o.paidMinor) }}</dd><dt>Reste</dt><dd [class.text-soon]="o.restMinor > 0">{{ fmt.money(o.restMinor) }}</dd></dl></div>

        @if (o.payments.length) {
          <h2 class="section-title">Paiements</h2>
          <div class="card-flush">
            @for (p of o.payments; track p.id) {
              <div class="row !min-h-14 text-[15px]" [class.opacity-50]="p.cancelledAt">
                <span class="row-main"><span class="block font-medium">{{ fmt.money(p.amountMinor) }} · {{ p.methodLabel }}</span><span class="row-sub block">{{ fmt.day(p.date) }} · reçu par {{ p.receivedBy.name }}{{ p.reference ? ' · réf. ' + p.reference : '' }}{{ p.cancelledAt ? ' · annulé' : '' }}</span></span>
              </div>
            }
          </div>
        }
        @if (o.deliveries.length) {
          <h2 class="section-title">Livraisons</h2>
          <div class="card-flush">
            @for (d of o.deliveries; track d.id) {
              <div class="row !min-h-14 text-[15px]"><gg-icon name="truck" /><span class="row-main">{{ deliveredCount(d.lines) }} livrés<span class="row-sub block">{{ fmt.day(d.date) }} · par {{ d.deliveredBy.name }}</span></span></div>
            }
          </div>
        }
        @if (session.canWrite() && open()) { <button class="btn btn-danger mt-6 w-full" (click)="sheet.set('cancel')">Annuler la commande</button> }
        <gg-audit-meta [meta]="o.meta" verb="Prise" />
      } @else { <gg-state kind="loading" /> }
    </div>
    @if (session.canWrite() && open()) {
      <div class="bottom-bar"><div class="flex gap-2">
        <button class="btn btn-outline flex-1 !min-h-14" (click)="sheet.set('pay')"><gg-icon name="cash" [size]="20" />Paiement</button>
        <button class="btn btn-primary flex-1 !w-auto" (click)="sheet.set('deliver')"><gg-icon name="truck" [size]="20" />Livrer</button>
      </div></div>
    }

    <gg-sheet [open]="sheet() !== null" (openChange)="!$event && sheet.set(null)" [title]="sheet() === 'pay' ? 'Paiement reçu' : sheet() === 'deliver' ? 'Livraison' : 'Annuler la commande'">
      @switch (sheet()) {
        @case ('pay') {
          <label class="label" for="amt">Montant</label>
          <input id="amt" class="field tnum text-[22px]" inputmode="numeric" [(ngModel)]="amount" />
          <div class="mt-3"><gg-segmented [options]="methodOptions()" [(value)]="methodId" label="Moyen de paiement" /></div>
          @if (needsRef()) { <input class="field mt-3" placeholder="Référence de la transaction" [(ngModel)]="reference" /> }
          <button class="btn btn-primary mt-4" [disabled]="!(+amount > 0) || !methodId()" (click)="pay()">Enregistrer {{ fmt.money(+amount || 0) }}</button>
        }
        @case ('deliver') {
          <div class="card-flush">
            @for (l of q.data()?.lines; track l.id) {
              <div class="row"><span class="row-main"><span class="row-title block">{{ l.label }}</span><span class="row-sub block">{{ l.quantity - l.delivered }} à livrer</span></span><gg-stepper [value]="deliver()[l.id] ?? 0" (valueChange)="setDeliver(l.id, $event)" [max]="l.quantity - l.delivered" [label]="l.label" /></div>
            }
          </div>
          <button class="btn btn-primary mt-4" [disabled]="!deliverTotal()" (click)="doDeliver()">Livrer {{ deliverTotal() }}</button>
        }
        @case ('cancel') {
          <input class="field" placeholder="Motif (obligatoire)" [(ngModel)]="cancelReason" />
          @if ((q.data()?.paidMinor ?? 0) > 0) {
            <label class="mt-3 flex min-h-11 items-center gap-3"><input type="checkbox" class="size-5 accent-[#c2410c]" [(ngModel)]="refund" />Rembourser {{ fmt.money(q.data()!.paidMinor) }}</label>
          }
          <button class="btn btn-danger mt-4 w-full" [disabled]="cancelReason.trim().length < 3" (click)="cancel()">Annuler la commande</button>
        }
      }
    </gg-sheet>
  `,
})
export class OrderPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  readonly id = input.required<string>();
  protected readonly q = query<Order>(() => ['order', this.id()], () => `/orders/${this.id()}`);
  private readonly methods = methodsQuery();
  protected readonly sheet = signal<'pay' | 'deliver' | 'cancel' | null>(null);
  protected readonly methodId = signal<string | null>(null);
  protected readonly deliver = signal<Record<string, number>>({});
  protected amount = '';
  protected reference = '';
  protected cancelReason = '';
  protected refund = true;
  protected readonly open = computed(() => !!this.q.data() && !['DELIVERED', 'CANCELLED'].includes(this.q.data()!.status));
  protected readonly methodOptions = computed<Option<string | null>[]>(() => (this.methods.data() ?? []).filter((m) => m.active).slice(0, 3).map((m) => ({ value: m.id, label: m.label.replace('Orange Money', 'Orange M.') })));
  protected readonly needsRef = computed(() => this.methods.data()?.find((m) => m.id === this.methodId())?.requiresReference ?? false);
  protected readonly deliverTotal = computed(() => Object.values(this.deliver()).reduce((a, b) => a + b, 0));
  protected readonly wa = computed(() => {
    const o = this.q.data();
    if (!o) return '';
    return whatsappLink(`Bonjour ${o.customerName}, votre commande ${o.code} (${o.lines.map((l) => l.quantity + ' ' + l.label).join(', ')}) est prévue ${this.fmt.day(o.wantedOn).toLowerCase()}. Reste à payer : ${this.fmt.money(o.restMinor)}.`, o.customerPhone);
  });
  private readonly act = command((api, x: { path: string; body: object }) => api.post(`/orders/${this.id()}/${x.path}`, x.body), { success: () => 'Enregistré' });

  constructor() {
    effect(() => {
      const o = this.q.data();
      if (o && this.sheet() === 'pay' && !this.amount) this.amount = String(o.restMinor);
      if (o && this.sheet() === 'deliver' && !this.deliverTotal()) this.deliver.set(Object.fromEntries(o.lines.map((l) => [l.id, l.quantity - l.delivered])));
    });
    effect(() => { const m = this.methods.data(); if (m?.length && !this.methodId()) this.methodId.set(m[0]!.id); });
  }

  deliveredCount(lines: Array<{ quantity: number }>) {
    return lines.reduce((a, l) => a + l.quantity, 0);
  }
  setDeliver(id: string, v: number) {
    this.deliver.update((d) => ({ ...d, [id]: v }));
  }
  private done = () => { this.sheet.set(null); this.amount = ''; this.reference = ''; this.deliver.set({}); };
  pay() {
    this.act.mutate({ path: 'payments', body: { date: this.fmt.today(), amountMinor: Math.round(+this.amount), methodId: this.methodId(), reference: this.reference.trim() || undefined } }, { onSuccess: this.done });
  }
  doDeliver() {
    const lines = Object.entries(this.deliver()).filter(([, q]) => q > 0).map(([lineId, quantity]) => ({ lineId, quantity }));
    this.act.mutate({ path: 'deliveries', body: { date: this.fmt.today(), lines } }, { onSuccess: this.done });
  }
  cancel() {
    this.act.mutate({ path: 'cancel', body: { reason: this.cancelReason.trim(), refund: this.refund } }, { onSuccess: this.done });
  }
}
