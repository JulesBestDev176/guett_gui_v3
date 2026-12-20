import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { WritableSignal } from '@angular/core';

@Component({
  selector: 'gg-pager',
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (page()() > 1 || hasNext()) {
      <nav aria-label="Pagination" class="mt-3 flex flex-wrap items-center justify-between gap-2">
        <button type="button" class="btn btn-outline" [disabled]="page()() <= 1 || busy()" (click)="page().update(n => n - 1)">Précédent</button>
        <span class="text-sm text-detail" aria-live="polite">Page {{ page()() }}</span>
        <button type="button" class="btn btn-outline" [disabled]="!hasNext() || busy()" (click)="page().update(n => n + 1)">Suivant</button>
      </nav>
    }
  `,
})
export class Pager {
  readonly page = input.required<WritableSignal<number>>();
  readonly hasNext = input.required<boolean>();
  readonly busy = input(false);
}
