import { Injectable, signal } from '@angular/core';

/** Capture l'événement beforeinstallprompt pour proposer l'installation PWA au bon moment. */
@Injectable({ providedIn: 'root' })
export class PwaInstall {
  private deferred: BeforeInstallPromptEvent | null = null;
  readonly canInstall = signal(false);

  constructor() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferred = e as BeforeInstallPromptEvent;
      this.canInstall.set(true);
    });
    window.addEventListener('appinstalled', () => {
      this.deferred = null;
      this.canInstall.set(false);
    });
  }

  async prompt(): Promise<void> {
    if (!this.deferred) return;
    await this.deferred.prompt();
    this.deferred = null;
    this.canInstall.set(false);
  }
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
}
