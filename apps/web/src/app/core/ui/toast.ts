import { Injectable, signal } from '@angular/core';

export interface Toast {
  id: number;
  message: string;
  tone: 'ok' | 'error' | 'info';
  action?: { label: string; run: () => void };
}

/** Messages courts en bas d'écran ; « Annuler » reste disponible quelques secondes (UX-5). */
@Injectable({ providedIn: 'root' })
export class Toasts {
  readonly list = signal<Toast[]>([]);
  private seq = 0;

  show(message: string, tone: Toast['tone'] = 'ok', action?: Toast['action'], ms = 5000): void {
    const t: Toast = { id: ++this.seq, message, tone, action };
    this.list.update((l) => [...l.slice(-2), t]);
    setTimeout(() => this.dismiss(t.id), ms);
  }

  error(message: string): void {
    this.show(message, 'error', undefined, 6000);
  }

  dismiss(id: number): void {
    this.list.update((l) => l.filter((x) => x.id !== id));
  }
}
