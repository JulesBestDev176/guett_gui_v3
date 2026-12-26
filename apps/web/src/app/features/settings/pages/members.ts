import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import type { Invitation, Member, Role } from '@guettgui/contracts';
import { ApiError } from '../../../core/api/api';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import { Toasts } from '../../../core/ui/toast';
import { Avatar, Chips, Icon, PageHeader, Sheet, StateView, TextField, type Option } from '../../../shared/ui';

@Component({
  selector: 'gg-members',
  imports: [Avatar, Chips, Icon, LabelPipe, PageHeader, RouterLink, Sheet, StateView, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="'members' | label: 'title'" />
    <div class="page !pb-40">
      @if (q.data(); as list) {
        <div class="card-flush">
          @for (m of list; track m.id) {
            <button type="button" class="row" [class.opacity-50]="m.status === 'DISABLED'" (click)="selected.set(m)">
              <gg-avatar [name]="m.fullName" [size]="40" />
              <span class="row-main"><span class="row-title block">{{ m.fullName }}{{ m.userId === session.me()?.user?.id ? (' ' + tr('pages.members.you')) : '' }}</span>
                <span class="row-sub block">{{ 'role' | label: m.role }}{{ m.status === 'DISABLED' ? tr('pages.members.disabledPart') : m.lastSeenAt ? tr('pages.members.seenPart', { date: fmt.when(m.lastSeenAt).toLowerCase() }) : tr('pages.members.neverPart') }}</span></span>
              <gg-icon name="chevron" [size]="18" color="var(--color-dash)" />
            </button>
          }
        </div>
      } @else { <gg-state kind="loading" /> }
      @if (session.me()?.subscription; as s) {
        @if (s.seats !== null) { <p class="hint mt-3 px-1">{{ seatsText(s.seatsUsed, s.seats) }} <a routerLink="/parametres/abonnement" class="font-semibold text-brand-text underline">{{ 'members' | label: 'moreSeats' }}</a></p> }
      }
      @if (invitations.data()?.length) {
        <h2 class="section-title">{{ 'members' | label: 'invitations' }}</h2>
        <div class="card-flush">
          @for (i of invitations.data(); track i.id) {
            <div class="row"><span class="tile"><gg-icon name="link" [size]="21" /></span><span class="row-main"><span class="row-title block">{{ 'role' | label: i.role }}</span><span class="row-sub block">{{ i.usedAt ? tr('pages.members.usedBy', { name: i.usedBy?.name }) : tr('pages.members.expires', { date: fmt.when(i.expiresAt) }) }}, {{ 'members.emailStatus' | label: i.emailStatus }}</span></span>
              @if (!i.usedAt && i.link) { <button class="btn btn-soft" (click)="copy(i.link)">{{ tr('pages.members.copy') }}</button> }</div>
          }
        </div>
      }
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" (click)="openInvite()">{{ 'members' | label: 'inviteButton' }}</button></div>

    <gg-sheet [(open)]="inviting" [title]="'members' | label: 'inviteTitle'">
      @if (link()) {
        @if (emailRequested() && emailStatus() === 'NOT_REQUESTED') { <p class="alert alert-info">{{ 'members' | label: 'emailDemoFallback' }}</p> }
        <p class="text-text">{{ tr('pages.members.linkHint', { date: fmt.when(expiresAt()) }) }}</p>
        @if (emailStatus()) { <p class="hint mt-2">{{ 'members.emailStatus' | label: emailStatus() }}</p> }
        <p class="mt-3 break-all rounded-tile bg-tile p-3 text-[14px]">{{ link() }}</p>
        <div class="mt-4 flex gap-2">
          <button class="btn btn-outline flex-1" (click)="copy(link()!)"><gg-icon name="copy" [size]="20" />{{ tr('pages.members.copy') }}</button>
          <a class="btn btn-primary flex-1 !w-auto" [href]="'https://wa.me/?text=' + encode(tr('pages.members.shareText', { link: link() }))" target="_blank" rel="noopener"><gg-icon name="share" [size]="20" />{{ tr('common.whatsapp') }}</a>
        </div>
      } @else if (emailStatus() === 'PENDING') {
        <p class="alert alert-good">{{ 'members' | label: 'emailQueued' }}</p>
      } @else {
        <span class="label">{{ tr('pages.members.role') }}</span>
        <gg-chips [options]="roles" [(value)]="role" [label]="tr('pages.members.role')" />
        <p class="hint mt-2">{{ role() === 'ADMIN' ? tr('pages.members.adminHint') : role() === 'MANAGER' ? tr('pages.members.managerHint') : tr('pages.members.viewerHint') }}</p>
        <gg-text-field class="mt-4" [label]="'members' | label: 'emailLabel'" icon="send" type="email" inputmode="email" fieldId="invite-email" autocomplete="email" [(value)]="email" [hint]="'members' | label: 'emailHint'" />
        <button class="btn btn-primary mt-4" [disabled]="invite.isPending()" (click)="createLink()">{{ email().trim() ? ('members' | label: 'sendInvitation') : ('members' | label: 'createLink') }}</button>
      }
    </gg-sheet>

    <gg-sheet [open]="!!selected()" (openChange)="!$event && selected.set(null)" [title]="selected()?.fullName ?? ''">
      @if (selected(); as m) {
        <span class="label">{{ tr('pages.members.role') }}</span>
        <gg-chips [options]="roles" [value]="m.role" (valueChange)="changeRole(m, $event)" [label]="tr('pages.members.role')" />
        @if (m.userId !== session.me()?.user?.id) {
          <button class="btn mt-6 w-full" [class.btn-danger]="m.status === 'ACTIVE'" [class.btn-outline]="m.status !== 'ACTIVE'" (click)="toggle(m)">{{ m.status === 'ACTIVE' ? tr('pages.members.disable') : tr('pages.members.enable') }}</button>
          <p class="hint mt-2">{{ tr('pages.members.historyHint') }}</p>
        }
      }
    </gg-sheet>
  `,
})
export class MembersPage {
  protected readonly tr = tr;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  private readonly toasts = inject(Toasts);
  private readonly t = inject(TranslocoService);
  protected readonly q = query<Member[]>(() => ['members'], () => '/members');
  protected readonly invitations = query<Invitation[]>(() => ['invitations'], () => '/invitations');
  protected readonly inviting = signal(false);
  protected readonly selected = signal<Member | null>(null);
  protected readonly role = signal<Role | null>('MANAGER');
  protected readonly link = signal<string | null>(null);
  protected readonly emailStatus = signal<Invitation['emailStatus'] | null>(null);
  protected readonly emailRequested = signal(false);
  protected readonly expiresAt = signal('');
  protected readonly email = signal('');
  protected readonly roles: Option<Role | null>[] = [{ value: 'MANAGER', label: tr('common.manager') }, { value: 'VIEWER', label: tr('pages.members.viewer') }, { value: 'ADMIN', label: tr('pages.members.admin') }];
  protected readonly invite = command((api, input: { role: Role; email?: string }) => api.post<Invitation>('/invitations', input), { success: () => tr('pages.members.invited') });
  private readonly update = command((api, x: { m: Member; role?: Role | null; toggle?: boolean }) => (x.toggle ? api.post(`/members/${x.m.id}/disable`) : api.patch(`/members/${x.m.id}`, { role: x.role }, x.m.meta.version)), { success: () => { void this.session.reload().catch(() => null); return tr('common.modified'); } });

  openInvite() {
    this.link.set(null);
    this.emailStatus.set(null);
    this.emailRequested.set(false);
    this.email.set('');
    this.inviting.set(true);
  }

  createLink() {
    const email = this.email().trim();
    this.invite.mutate({ role: this.role()!, ...(email ? { email } : {}) }, {
      onSuccess: (i) => {
        this.link.set(i.link);
        this.emailStatus.set(i.emailStatus);
        this.emailRequested.set(!!email);
        this.expiresAt.set(i.expiresAt);
      },
    });
  }
  protected seatsText(used: number, seats: number): string {
    return this.t.translate('subscription.seats', { used, seats });
  }
  encode(s: string) {
    return encodeURIComponent(s);
  }
  changeRole(m: Member, role: Role | null) {
    if (role && role !== m.role) this.update.mutate({ m, role }, { onSuccess: () => this.selected.set(null) });
  }
  toggle(m: Member) {
    this.update.mutate({ m, toggle: true }, { onSuccess: () => this.selected.set(null) });
  }
  async copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      this.toasts.show(tr('pages.members.linkCopied'));
    } catch (e) {
      this.toasts.error(e instanceof ApiError ? e.message : tr('pages.members.copyFailed'));
    }
  }
}
