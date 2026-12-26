import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Customer, MoneySummary } from '@guettgui/contracts';
import { command, pagedQuery, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Art, Avatar, Chips, PageHeader, Sheet, StateView, TextField, type Option } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';
import { channelsQuery } from '../data-access/sales';

@Component({
  selector: 'gg-customers',
  imports: [Art, Avatar, Chips, PageHeader, Pager, RouterLink, Sheet, StateView, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Clients" />
    <div class="page !pb-40">
      @if (owed(); as o) {
        <section class="hero mb-3.5">
          <gg-art name="cash" [size]="60" class="hero-art" />
          <p class="hero-value !text-[34px]">{{ fmt.money(o.total) }}</p>
          <p class="hero-sub">à encaisser chez {{ o.customers }} client{{ o.customers > 1 ? 's' : '' }}</p>
        </section>
      }
      <gg-text-field label="Nom ou téléphone" icon="search" [(value)]="search" />
      @if (q.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else if (!q.data()?.length) { <div class="mt-3"><gg-state [title]="search() ? 'Aucun client trouvé' : 'Aucun client'" [message]="search() ? 'Essayez un autre nom.' : 'Ajoutez votre premier client.'" icon="users" /></div> }
      @else {
        <div class="card-flush mt-3">
          @for (c of q.data(); track c.id) {
            <a [routerLink]="['/clients', c.id]" class="row">
              <gg-avatar [name]="c.name" [size]="42" />
              <span class="row-main"><span class="row-title block">{{ c.name }}</span><span class="row-sub block">{{ [c.phone, c.zone].filter(isText).join(', ') || 'Sans téléphone' }}</span></span>
              @if (c.balanceMinor > 0) { <b class="tnum shrink-0 text-right">{{ fmt.amount(c.balanceMinor) }}<span class="row-sub block font-normal">à encaisser</span></b> }
              @else if (c.balanceMinor < 0) { <span class="badge badge-good shrink-0">Avance {{ fmt.amount(-c.balanceMinor) }}</span> }
              @else { <span class="badge shrink-0">À jour</span> }
            </a>
          }
        </div>
      }
      <gg-pager [page]="q.page" [hasNext]="q.hasNext()" [busy]="q.isPending()" />
    </div>
    @if (session.canWrite()) { <div class="bottom-bar"><button class="btn btn-primary" (click)="openAdd()">Nouveau client</button></div> }

    <gg-sheet [(open)]="sheetAdd" title="Nouveau client">
      <gg-text-field label="Nom" icon="user" [(value)]="newName" [error]="submitted() ? nameErr() || null : null" />
      <gg-text-field class="mt-3" label="Téléphone, facultatif" icon="phone" type="tel" inputmode="tel" [(value)]="newPhone" [error]="submitted() ? phoneErr() || null : null" />
      <gg-text-field class="mt-3" label="Quartier, facultatif" icon="house" [(value)]="newZone" />
      @if (channelOptions().length) {
        <h3 class="label mt-4">Comment vous a-t-il connu</h3>
        <gg-chips [options]="channelOptions()" [(value)]="channelId" label="Comment vous a-t-il connu" />
      }
      <button class="btn btn-primary mt-5" [disabled]="save.isPending()" (click)="create()">{{ save.isPending() ? 'Ajout…' : 'Ajouter' }}</button>
    </gg-sheet>
  `,
})
export class CustomersPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly search = signal('');
  protected readonly q = pagedQuery<Customer>(() => ['customers'], () => '/customers', () => ({ q: this.search() }), 15);

  private readonly money = query<MoneySummary>(() => ['money', 'all'], () => '/money/summary', () => ({ month: 'all' }));
  protected readonly owed = computed(() => {
    const list = this.money.data()?.receivables ?? [];
    return list.length ? { total: list.reduce((a, r) => a + r.amountMinor, 0), customers: list.length } : null;
  });
  private readonly channels = channelsQuery();
  protected readonly channelOptions = computed<Option<string | null>[]>(() => (this.channels.data() ?? []).filter((c) => c.active).map((c) => ({ value: c.id, label: c.label })));
  protected readonly channelId = signal<string | null>(null);
  protected readonly isText = (v: string | null): v is string => !!v;

  protected readonly sheetAdd = signal(false);
  protected readonly submitted = signal(false);
  protected readonly newName = signal('');
  protected readonly newPhone = signal('');
  protected readonly newZone = signal('');

  protected readonly nameErr = computed(() => {
    const v = this.newName().trim();
    if (!v) return 'Écrivez le nom du client';
    if (v.length < 2) return 'Deux lettres au moins';
    return '';
  });

  protected readonly phoneErr = computed(() => {
    const v = this.newPhone().trim();
    if (!v) return '';
    const digits = v.replace(/\D/g, '');
    if (digits.length < 6) return 'Numéro trop court';
    if (!/^[+\d\s\-().]+$/.test(v)) return 'Des chiffres seulement';
    return '';
  });

  protected readonly save = command((api, body: unknown) => api.post('/customers', body), { success: () => 'Client ajouté' });

  openAdd() {
    this.sheetAdd.set(true);
    this.submitted.set(false);
    this.newName.set('');
    this.newPhone.set('');
    this.newZone.set('');
    this.channelId.set(null);
  }

  create() {
    this.submitted.set(true);
    if (this.nameErr() || this.phoneErr()) return;
    this.save.mutate(
      { name: this.newName().trim(), phone: this.newPhone().trim() || undefined, zone: this.newZone().trim() || undefined, channelId: this.channelId() ?? undefined },
      { onSuccess: () => { this.sheetAdd.set(false); } }
    );
  }
}
