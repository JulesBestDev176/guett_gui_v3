import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { command } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Avatar, Icon, PageHeader, Sheet, StateView } from '../../../shared/ui';
import { customersQuery } from '../data-access/sales';

const PS = 15;

@Component({
  selector: 'gg-customers',
  imports: [FormsModule, RouterLink, Avatar, Icon, PageHeader, Sheet, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Clients" />
    <div class="page">
      <div class="relative"><span class="absolute left-3 top-3.5 text-detail"><gg-icon name="search" [size]="22" /></span>
        <input class="field !pl-11" placeholder="Nom ou telephone" [ngModel]="search()" (ngModelChange)="search.set($event); showAll.set(false)" aria-label="Chercher un client" /></div>
      @if (q.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else if (!q.data()?.length) { <div class="mt-3"><gg-state title="Aucun client" message="Ajoutez votre premier client." icon="users" /></div> }
      @else {
        <div class="card-flush mt-3">
          @for (c of visible(); track c.id) {
            <a [routerLink]="['/clients', c.id]" class="row">
              <gg-avatar [name]="c.name" [size]="40" />
              <span class="row-main"><span class="row-title block">{{ c.name }}</span><span class="row-sub block">{{ c.phone ?? '—' }}{{ c.zone ? ' · ' + c.zone : '' }}</span></span>
              @if (c.balanceMinor > 0) { <span class="text-[14px] font-semibold text-soon">{{ fmt.money(c.balanceMinor) }}</span> }
              @else if (c.balanceMinor < 0) { <span class="text-[14px] font-semibold text-good">avance {{ fmt.money(-c.balanceMinor) }}</span> }
            </a>
          }
        </div>
        @if ((q.data()?.length ?? 0) > ps) {
          <button class="btn btn-outline mt-3 w-full" (click)="showAll.set(!showAll())">
            @if (showAll()) { Voir moins } @else { Voir les {{ (q.data()?.length ?? 0) - ps }} autres }
          </button>
        }
      }
      @if (session.canWrite()) {
        <button class="btn btn-outline mt-4 w-full" (click)="openAdd()"><gg-icon name="plus" [size]="20" />Nouveau client</button>
      }
    </div>

    <gg-sheet [(open)]="sheetAdd" title="Nouveau client">
      <label class="hint mb-1 block">Nom *</label>
      <input class="field" [class.border-warn]="submitted() && nameErr()" placeholder="ex. Amadou Diallo" [ngModel]="newName()" (ngModelChange)="newName.set($event)" aria-label="Nom" />
      @if (submitted() && nameErr()) { <p class="hint text-warn mt-1">{{ nameErr() }}</p> }

      <label class="hint mb-1 mt-3 block">Telephone</label>
      <input class="field" [class.border-warn]="submitted() && phoneErr()" placeholder="ex. +221 77 123 45 67" type="tel" [ngModel]="newPhone()" (ngModelChange)="newPhone.set($event)" aria-label="Telephone" />
      @if (submitted() && phoneErr()) { <p class="hint text-warn mt-1">{{ phoneErr() }}</p> }
      <p class="hint mt-1">Tout format accepte (+221, +33, +1…)</p>

      <label class="hint mb-1 mt-3 block">Zone / Quartier</label>
      <input class="field" placeholder="ex. Medina" [ngModel]="newZone()" (ngModelChange)="newZone.set($event)" aria-label="Zone" />

      <button class="btn btn-primary mt-4" [disabled]="save.isPending()" (click)="create()">
        {{ save.isPending() ? 'Ajout...' : 'Ajouter' }}
      </button>
    </gg-sheet>
  `,
})
export class CustomersPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly ps = PS;
  protected readonly search = signal('');
  protected readonly showAll = signal(false);
  protected readonly q = customersQuery(() => this.search());
  protected readonly allCustomers = customersQuery();
  protected readonly visible = computed(() => {
    const all = this.q.data() ?? [];
    return this.showAll() ? all : all.slice(0, PS);
  });

  protected readonly sheetAdd = signal(false);
  protected readonly submitted = signal(false);
  protected readonly newName = signal('');
  protected readonly newPhone = signal('');
  protected readonly newZone = signal('');

  protected readonly nameErr = computed(() => {
    const v = this.newName().trim();
    if (!v) return 'Le nom est requis';
    if (v.length < 2) return 'Minimum 2 caracteres';
    return '';
  });

  protected readonly phoneErr = computed(() => {
    const v = this.newPhone().trim();
    if (!v) return '';
    const digits = v.replace(/\D/g, '');
    if (digits.length < 6) return 'Numero trop court (minimum 6 chiffres)';
    if (!/^[+\d\s\-().]+$/.test(v)) return 'Caracteres non valides';
    const existing = this.allCustomers.data()?.find((c) => c.phone && this.normalizePhone(c.phone) === this.normalizePhone(v));
    if (existing) return `Ce numero est deja utilise par ${existing.name}`;
    return '';
  });

  protected readonly save = command((api, body: unknown) => api.post('/customers', body), { success: () => 'Client ajoute' });

  openAdd() {
    this.sheetAdd.set(true);
    this.submitted.set(false);
    this.newName.set('');
    this.newPhone.set('');
    this.newZone.set('');
  }

  normalizePhone(p: string): string {
    return p.replace(/\D/g, '');
  }

  create() {
    this.submitted.set(true);
    if (this.nameErr() || this.phoneErr()) return;
    this.save.mutate(
      { name: this.newName().trim(), phone: this.newPhone().trim() || undefined, zone: this.newZone().trim() || undefined },
      { onSuccess: () => { this.sheetAdd.set(false); } }
    );
  }
}
