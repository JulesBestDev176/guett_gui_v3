import { ChangeDetectionStrategy, Component, ElementRef, effect, input, output, viewChild } from '@angular/core';

/** Fenêtre native : focus retenu et Échap gérés par le navigateur. */
@Component({
  selector: 'ga-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #box [attr.aria-label]="heading()" (close)="closed.emit()">
      <div class="mb-4 flex items-start justify-between gap-4">
        <h2 class="!text-[20px]">{{ heading() }}</h2>
        <button type="button" class="btn !min-h-9 !px-3" (click)="box.close()">Fermer</button>
      </div>
      <ng-content />
    </dialog>
  `,
})
export class Dialog {
  readonly heading = input.required<string>();
  readonly closed = output<void>();
  private readonly box = viewChild.required<ElementRef<HTMLDialogElement>>('box');

  constructor() {
    effect(() => this.box().nativeElement.showModal());
  }
}
