import { ChangeDetectionStrategy, Component, ElementRef, effect, input, model, viewChild } from '@angular/core';
import { Icon } from './icon';
import { tr } from '../../core/i18n/i18n';

/** Feuille du bas (bottom sheet) basée sur <dialog> : focus piégé, Échap pour fermer. */
@Component({
  selector: 'gg-sheet',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    dialog { margin: auto auto 0; padding: 0; border: 0; width: 100%; max-width: 560px; max-height: 94dvh; overflow-y: auto; scrollbar-width: none; background: transparent; }
    dialog::backdrop { background: rgb(11 60 38 / 0.6); animation: var(--animate-fade-in); }
    @media (min-width: 768px) { dialog { margin: auto; } }
  `,
  template: `
    <dialog #dlg (close)="open.set(false)" (click)="backdrop($event)" [attr.aria-label]="title()">
      <div class="animate-sheet-up rounded-t-sheet bg-white px-6 pb-[calc(24px+env(safe-area-inset-bottom))] pt-2.5 md:rounded-sheet">
        <div class="mx-auto mb-2 h-[5px] w-11 rounded-full bg-line-strong md:hidden"></div>
        <div class="mb-4 flex items-center justify-between gap-3">
          <h2 class="text-[21px] font-bold">{{ title() }}</h2>
          <button type="button" class="flex size-[46px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-white text-brand-text hover:bg-brand-tint" [attr.aria-label]="tr('pages.sheet.close')" (click)="open.set(false)"><gg-icon name="close" [size]="21" [stroke]="2.1" /></button>
        </div>
        <ng-content />
      </div>
    </dialog>
  `,
})
export class Sheet {
  protected readonly tr = tr;
  readonly open = model(false);
  readonly title = input('');
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    effect(() => {
      const d = this.dlg().nativeElement;
      if (this.open() && !d.open) d.showModal();
      if (!this.open() && d.open) d.close();
    });
  }

  backdrop(e: MouseEvent) {
    if (e.target === this.dlg().nativeElement) this.open.set(false);
  }
}
