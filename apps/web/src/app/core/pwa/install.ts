import { Injectable, computed, signal } from '@angular/core';

const DISMISS_KEY = 'gg.install.dismissedAt';
/** Après un « Plus tard », la bannière revient au bout de 7 jours. Le bouton du menu reste toujours là. */
const DISMISS_DAYS = 7;

/**
 * Installation de la PWA sur l'écran d'accueil.
 * - Android / Chrome / Edge : on garde l'événement `beforeinstallprompt` et on ouvre la boîte native au clic.
 * - iPhone / iPad : Safari n'a pas cette boîte ; on affiche la marche à suivre (Partager → Sur l'écran d'accueil).
 * Rien n'est proposé si l'application tourne déjà installée.
 */
@Injectable({ providedIn: 'root' })
export class PwaInstall {
  private deferred: BeforeInstallPromptEvent | null = null;
  private readonly hasPrompt = signal(false);
  private readonly installed = signal(isStandalone());
  private readonly dismissedAt = signal(readDismissed());

  /** iPhone ou iPad (les iPad récents se présentent comme un Mac tactile). */
  readonly ios = isIos();
  /** Ouvre la feuille d'aide iPhone. */
  readonly iosHelp = signal(false);

  /** Le bouton « Installer » a un sens sur ce téléphone. */
  readonly canInstall = computed(() => !this.installed() && (this.hasPrompt() || this.ios));
  /** La bannière du bas : seulement si l'utilisateur ne l'a pas écartée récemment. */
  readonly showBanner = computed(() => {
    if (!this.canInstall()) return false;
    const at = this.dismissedAt();
    return at === null || Date.now() - at > DISMISS_DAYS * 86_400_000;
  });

  constructor() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferred = e as BeforeInstallPromptEvent;
      this.hasPrompt.set(true);
    });
    window.addEventListener('appinstalled', () => {
      this.deferred = null;
      this.hasPrompt.set(false);
      this.installed.set(true);
    });
  }

  async prompt(): Promise<void> {
    if (this.deferred) {
      await this.deferred.prompt();
      const choice = await this.deferred.userChoice.catch(() => null);
      this.deferred = null;
      this.hasPrompt.set(false);
      if (choice?.outcome === 'accepted') this.installed.set(true);
      return;
    }
    if (this.ios) this.iosHelp.set(true);
  }

  dismiss(): void {
    const now = Date.now();
    this.dismissedAt.set(now);
    try {
      localStorage.setItem(DISMISS_KEY, String(now));
    } catch {
      /* stockage indisponible (navigation privée) : la bannière reviendra au prochain lancement */
    }
  }
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function readDismissed(): number | null {
  try {
    const v = Number(localStorage.getItem(DISMISS_KEY));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}
