import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { WritableSignal } from '@angular/core';
import { tr } from '../../core/i18n/i18n';

@Component({
  selector: 'gg-pager',
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (page()() > 1 || hasNext()) {
      <nav [attr.aria-label]="tr('pages.pager.title')" class="mt-3 flex flex-wrap items-center justify-between gap-2">
        <button type="button" class="btn btn-outline" [disabled]="page()() <= 1 || busy()" (click)="page().update(n => n - 1)">{{ tr('pages.pager.previous') }}</button>
        <span class="text-sm text-detail" aria-live="polite">{{ tr('pages.pager.page', { page: page()() }) }}</span>
        <button type="button" class="btn btn-outline" [disabled]="!hasNext() || busy()" (click)="page().update(n => n + 1)">{{ tr('common.next') }}</button>
      </nav>
    }
  `,
})
export class Pager {
  protected readonly tr = tr;
  readonly page = input.required<WritableSignal<number>>();
  readonly hasNext = input.required<boolean>();
  readonly busy = input(false);
}
