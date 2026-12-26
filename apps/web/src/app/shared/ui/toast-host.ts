import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Toasts } from '../../core/ui/toast';
import { Icon } from './icon';

@Component({
  selector: 'gg-toast-host',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'pointer-events-none fixed inset-x-0 bottom-[112px] z-50 flex flex-col items-center gap-2 px-4 md:bottom-6' },
  template: `
    <div class="contents" role="status" aria-live="polite">
      @for (t of toasts.list(); track t.id) {
        <div class="pointer-events-auto flex w-full max-w-[528px] animate-sheet-up items-center gap-3 rounded-[20px] px-4 py-3 text-[14.5px] font-semibold text-white shadow-fab"
          [class.bg-deep]="t.tone !== 'error'" [class.bg-bad]="t.tone === 'error'">
          <gg-icon [name]="t.tone === 'error' ? 'warning' : t.tone === 'ok' ? 'check' : 'info'" [size]="20" />
          <span class="flex-1">{{ t.message }}</span>
          @if (t.action; as a) {
            <button type="button" class="min-h-11 rounded-lg px-2 font-bold text-mint underline underline-offset-4" (click)="a.run(); toasts.dismiss(t.id)">{{ a.label }}</button>
          }
        </div>
      }
    </div>
  `,
})
export class ToastHost {
  protected readonly toasts = inject(Toasts);
}
