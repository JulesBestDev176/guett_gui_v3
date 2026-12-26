import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { PlatformFarmRow } from '@guettgui/contracts';
import { endText, moment, reminder, stateOf, whatsapp } from '../core/format';

@Component({
  selector: 'ga-farm-table',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card overflow-x-auto !p-0">
      <table class="table">
        <thead><tr><th>Élevage</th><th>État</th><th>Fin</th><th>Places</th><th>Dernière connexion</th><th><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>
          @for (f of farms(); track f.id) {
            <tr>
              <td><a [routerLink]="['/elevages', f.id]" class="font-bold text-deep">{{ f.name }}</a><br /><span class="hint">{{ f.owner?.name ?? 'Sans administrateur' }}</span></td>
              <td><span class="badge" [class]="state(f).badge">{{ state(f).label }}</span></td>
              <td class="num">{{ end(f.subscription) }}</td>
              <td class="num whitespace-nowrap">{{ f.subscription.seatsUsed }}{{ f.subscription.seats === null ? ', sans limite' : ' sur ' + f.subscription.seats }}</td>
              <td class="hint num">{{ moment(f.lastSeenAt) }}</td>
              <td class="text-right">
                @if (f.subscription.remind && f.owner?.phone) { <a class="btn whitespace-nowrap" [href]="remind(f)" target="_blank" rel="noopener">Relancer</a> }
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class FarmTable {
  readonly farms = input.required<PlatformFarmRow[]>();
  protected readonly end = endText;
  protected readonly moment = moment;
  protected state(f: PlatformFarmRow) {
    return stateOf(f.subscription.state);
  }
  protected remind(f: PlatformFarmRow) {
    return whatsapp(f.owner!.phone!, reminder(f.name, f.owner!.name, f.subscription));
  }
}
