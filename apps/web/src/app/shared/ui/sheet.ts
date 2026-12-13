import { ChangeDetectionStrategy, Component, ElementRef, effect, input, model, viewChild } from '@angular/core';
import { Icon } from './icon';

/** Feuille du bas (bottom sheet) basée sur <dialog> : focus piégé, Échap pour fermer. */
@Component({
  selector: 'gg-sheet',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    dialog { margin: auto auto 0; padding: 0; border: 0; width: 100%; max-width: 560px; max-height: 88dvh; background: transparent; }
    dialog::backdrop { background: rgb(28 25 23 / 0.45); animation: var(--animate-fade-in); }
    @media (min-width: 768px) { dialog { margin: auto; } }
  `,
  template: `
    <dialog #dlg (close)="open.set(false)" (click)="backdrop($event)" [attr.aria-label]="title()">
      <div class="animate-sheet-up rounded-t-sheet bg-white px-4 pb-[calc(20px+env(safe-area-inset-bottom))] pt-2 md:rounded-sheet">
        <div class="mx-auto mb-2 h-1 w-10 rounded-full bg-line-strong md:hidden"></div>
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-[20px] font-semibold">{{ title() }}</h2>
          <button type="button" class="flex size-11 items-center justify-center rounded-full hover:bg-tile" aria-label="Fermer" (click)="open.set(false)"><gg-icon name="close" /></button>
        </div>
        <ng-content />
      </div>
    </dialog>
  `,
})
export class Sheet {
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
