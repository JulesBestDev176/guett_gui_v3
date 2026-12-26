import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { acceptInvitationInput } from '@guettgui/contracts';
import { Api, ApiError } from '../../../core/api/api';
import { Session } from '../../../core/auth/session';
import { TranslocoService } from '@jsverse/transloco';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import { StateView, TextField } from '../../../shared/ui';
import { AuthFrame } from './auth-frame';

@Component({
  selector: 'gg-invitation',
  imports: [RouterLink, AuthFrame, StateView, LabelPipe, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-auth-frame [title]="tr('pages.invitation.title')" [subtitle]="invitation()" [centered]="true" backTo="/connexion">
      @if (info.isPending()) { <gg-state kind="loading" /> }
      @else if (info.isError()) {
        <gg-state [title]="tr('pages.invitation.expired')" [message]="tr('pages.invitation.askNewLink')" icon="link" />
        <a routerLink="/connexion" class="btn btn-ghost self-center">{{ tr('common.signIn') }}</a>
      } @else {
        <form class="flex flex-col gap-3.5" (submit)="$event.preventDefault(); submit()" novalidate>
          <gg-text-field fieldId="name" [label]="tr('common.yourName')" icon="user" autocomplete="name" [maxlength]="120" [(value)]="fullName" />
          <gg-text-field fieldId="id" [label]="tr('common.phoneOrEmail')" icon="phone" autocomplete="username" inputmode="email" [(value)]="identifier" />
          <gg-text-field fieldId="password" [label]="tr('common.password')" icon="lock" type="password" autocomplete="new-password" [maxlength]="200" [(value)]="password" />
          <gg-text-field fieldId="confirm-password" [label]="'auth' | label: 'confirmPassword'" [toggleName]="tr('common.confirmation')" icon="lock" type="password" autocomplete="new-password" [maxlength]="200" [(value)]="confirmPassword" [error]="confirmPassword() && password() !== confirmPassword() ? ('auth' | label: 'passwordMismatch') : null" />
          @if (error()) { <p class="alert alert-bad" role="alert">{{ error() }}</p> }
          <button class="btn btn-primary" [disabled]="busy() || !confirmPassword()">{{ tr('pages.invitation.join') }}</button>
        </form>
      }
    </gg-auth-frame>
  `,
})
export class InvitationPage {
  protected readonly tr = tr;
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  readonly token = input.required<string>();
  protected readonly info = injectQuery(() => ({ queryKey: ['invitation', this.token()], queryFn: () => this.api.get<{ farmName: string; role: string; invitedBy: string }>(`/invitations/${this.token()}`), retry: false }));
  private readonly t = inject(TranslocoService);
  protected readonly invitation = computed(() => {
    const i = this.info.data();
    return i ? tr('pages.invitation.invites', { invitedBy: i.invitedBy, farmName: i.farmName, n: this.t.translate(`role.${i.role}`).toLowerCase() }) : '';
  });
  protected readonly fullName = signal('');
  protected readonly identifier = signal('');
  protected readonly password = signal('');
  protected readonly confirmPassword = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  async submit() {
    if (!this.confirmPassword() || this.password() !== this.confirmPassword()) return;
    const p = acceptInvitationInput.safeParse({ token: this.token(), fullName: this.fullName(), identifier: this.identifier(), password: this.password() });
    if (!p.success) return this.error.set(p.error.issues[0]?.message ?? tr('common.invalidData'));
    this.busy.set(true);
    try {
      const r = await this.api.post<{ accessToken: string }>('/invitations/accept', p.data);
      await this.session.adopt(r.accessToken);
      await this.router.navigateByUrl('/');
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : tr('common.unexpected'));
    } finally {
      this.busy.set(false);
    }
  }
}
