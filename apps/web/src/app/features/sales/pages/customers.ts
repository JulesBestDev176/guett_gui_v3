import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Format } from '../../../core/format/format';
import { Avatar, Icon, PageHeader, StateView } from '../../../shared/ui';
import { customersQuery } from '../data-access/sales';

@Component({
  selector: 'gg-customers',
  imports: [FormsModule, RouterLink, Avatar, Icon, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Clients" />
    <div class="page">
      <div class="relative"><span class="absolute left-3 top-3.5 text-detail"><gg-icon name="search" [size]="22" /></span>
        <input class="field !pl-11" placeholder="Nom ou téléphone" [ngModel]="search()" (ngModelChange)="search.set($event)" aria-label="Chercher un client" /></div>
      @if (q.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else if (!q.data()?.length) { <div class="mt-3"><gg-state title="Aucun client" message="Un client est créé automatiquement à sa première commande." icon="users" /></div> }
      @else {
        <div class="card-flush mt-3">
          @for (c of q.data(); track c.id) {
            <a [routerLink]="['/clients', c.id]" class="row">
              <gg-avatar [name]="c.name" [size]="40" />
              <span class="row-main"><span class="row-title block">{{ c.name }}</span><span class="row-sub block">{{ c.phone ?? '—' }}{{ c.zone ? ' · ' + c.zone : '' }}</span></span>
              @if (c.balanceMinor > 0) { <span class="text-[14px] font-semibold text-soon">{{ fmt.money(c.balanceMinor) }}</span> }
              @else if (c.balanceMinor < 0) { <span class="text-[14px] font-semibold text-good">avance {{ fmt.money(-c.balanceMinor) }}</span> }
            </a>
          }
        </div>
      }
    </div>
  `,
})
export class CustomersPage {
  protected readonly fmt = inject(Format);
  protected readonly search = signal('');
  protected readonly q = customersQuery(() => this.search());
}
