import { Injectable, signal } from '@angular/core';

export interface Notice {
  text: string;
  link?: { path: string; label: string };
}

@Injectable({ providedIn: 'root' })
export class Toast {
  readonly notice = signal<Notice | null>(null);
  private timer = 0;

  show(text: string, link?: Notice['link']) {
    clearTimeout(this.timer);
    this.notice.set({ text, link });
    this.timer = window.setTimeout(() => this.notice.set(null), 5000);
  }
  hide() {
    this.notice.set(null);
  }
}
