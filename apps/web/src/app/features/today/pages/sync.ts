import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Session } from '../../../core/auth/session';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import { Format } from '../../../core/format/format';
import { Outbox } from '../../../core/offline/outbox';
import { Icon, PageHeader, StateView } from '../../../shared/ui';

@Component({
  selector: 'gg-sync-page',
  imports: [Icon, LabelPipe, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.sync')" />
    <div class="page">
      <section class="hero !min-h-0 !flex-row !items-center !justify-start gap-3.5">
        <span class="tile"><gg-icon [name]="outbox.online() ? 'cloudOk' : 'cloudOff'" [size]="24" /></span>
        <span class="flex-1"><b class="block text-[17px]">{{ outbox.online() ? tr('pages.sync.online') : tr('pages.sync.offline') }}</b><span class="block text-[14px] text-mint">{{ outbox.pending().length ? tr('pages.sync.pending', { count: outbox.pending().length }) : tr('common.allSent') }}</span></span>
      </section>
      @if (session.locked() && outbox.pending().length) { <p class="alert alert-soon mt-3.5">{{ 'subscription' | label: 'syncWaits' }}</p> }
      @else if (outbox.pending().length && outbox.online()) { <button class="btn btn-primary mt-3.5" [disabled]="outbox.syncing()" (click)="outbox.flush()">{{ outbox.syncing() ? tr('common.sending') : tr('pages.sync.sendNow') }}</button> }
      @if (outbox.quarantined()) {
        <p class="alert alert-info mt-3">{{ tr('pages.sync.legacy') }}</p>
      }
      @if (outbox.pending().length) {
        <h2 class="section-title">{{ tr('pages.sync.waiting') }}</h2>
        <div class="card-flush">
          @for (w of outbox.pending(); track w.key) {
            <div class="row">
              <span class="tile"><gg-icon [name]="w.error ? 'warning' : 'clock'" [size]="21" [color]="w.error ? 'var(--color-bad)' : 'currentColor'" /></span>
              <span class="row-main"><span class="row-title block">{{ w.label }}</span><span class="row-sub block" [class.!text-bad]="!!w.error">{{ w.error ?? tr('pages.sync.writtenOn', { date: fmt.when(w.createdAt) }) }}</span></span>
              @if (w.error) { <button class="btn btn-ghost" (click)="outbox.discard(w.key)">{{ tr('common.remove') }}</button> }
            </div>
          }
        </div>
      } @else {
        <div class="mt-4"><gg-state [title]="tr('pages.sync.none')" [message]="tr('pages.sync.noneHint')" icon="cloudOk" /></div>
      }
    </div>
  `,
})
export class SyncPage {
  protected readonly tr = tr;
  protected readonly session = inject(Session);
  protected readonly outbox = inject(Outbox);
  protected readonly fmt = inject(Format);
}
