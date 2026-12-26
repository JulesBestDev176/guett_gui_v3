import { inject, Injectable } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';
import { Toasts } from '../ui/toast';
import { tr } from '../i18n/i18n';

/** Détecte les nouvelles versions du Service Worker et propose un rechargement. */
@Injectable({ providedIn: 'root' })
export class PwaUpdate {
  private readonly swUpdate = inject(SwUpdate);
  private readonly toasts = inject(Toasts);

  init(): void {
    if (!this.swUpdate.isEnabled) return;

    // Vérifier immédiatement puis toutes les 15 minutes
    void this.swUpdate.checkForUpdate();
    setInterval(() => void this.swUpdate.checkForUpdate(), 15 * 60 * 1000);

    // Quand une version est prête, proposer le rechargement
    this.swUpdate.versionUpdates
      .pipe(filter((e): e is VersionReadyEvent => e.type === 'VERSION_READY'))
      .subscribe(() => {
        this.toasts.show(
          tr('pages.update.newVersion'),
          'info',
          {
            label: tr('pages.update.reload'),
            run: () => { document.location.reload(); },
          },
          60 * 60 * 1000, // reste 1h (l'utilisateur doit cliquer)
        );
      });
  }
}
