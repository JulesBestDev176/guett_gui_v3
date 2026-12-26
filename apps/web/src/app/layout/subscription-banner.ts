import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { Session } from '../core/auth/session';
import { Format } from '../core/format/format';
import { LabelPipe } from '../core/i18n/i18n';

/** Rappel avant la fin, délai en cours, ou saisies bloquées (R-AB-2) : visible par tous les membres. */
@Component({
  selector: 'gg-subscription-banner',
  imports: [RouterLink, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:visibilitychange)': 'refresh()' },
  template: `
    @if (text(); as t) {
      <div class="flex items-center justify-between gap-3 px-4 py-2.5 text-[14px] font-semibold" [class]="locked() ? 'bg-bad-tint text-bad' : 'bg-soon-tint text-soon'" role="status">
        <span>{{ t }}</span>
        <a routerLink="/parametres/abonnement" class="shrink-0 rounded-xl px-2 py-1.5 underline">{{ 'subscription' | label: 'see' }}</a>
      </div>
    }
  `,
})
export class SubscriptionBanner {
  private readonly session = inject(Session);
  private readonly fmt = inject(Format);
  private readonly t = inject(TranslocoService);
  private readonly subscription = computed(() => this.session.me()?.subscription);
  protected readonly locked = computed(() => this.subscription()?.writable === false);

  protected readonly text = computed(() => {
    const s = this.subscription();
    if (!s) return null;
    if (s.state === 'SUSPENDED') return this.t.translate<string>('subscription.bannerSuspended');
    if (s.state === 'EXPIRED') return this.t.translate<string>('subscription.bannerExpired');
    if (!s.remind || !s.endsOn || !s.locksOn) return null;
    const date = this.fmt.day(s.state === 'GRACE' ? s.locksOn : s.endsOn).toLowerCase();
    return this.t.translate<string>(s.state === 'GRACE' ? 'subscription.bannerGrace' : s.state === 'TRIAL' ? 'subscription.bannerTrial' : 'subscription.bannerSoon', { date });
  });

  /** L'application reste ouverte des jours sur un téléphone : au retour à l'écran, un renouvellement est pris en compte. */
  protected refresh(): void {
    if (document.visibilityState === 'visible' && this.text()) void this.session.reload().catch(() => null);
  }
}
