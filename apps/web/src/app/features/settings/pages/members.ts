import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Invitation, Member, Role } from '@guettgui/contracts';
import { ApiError } from '../../../core/api/api';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { Toasts } from '../../../core/ui/toast';
import { Avatar, Icon, PageHeader, Segmented, Sheet, StateView } from '../../../shared/ui';

@Component({
  selector: 'gg-members',
  imports: [FormsModule, Avatar, Icon, PageHeader, Segmented, Sheet, StateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="'members' | label: 'title'" />
    <div class="page">
      @if (q.data(); as list) {
        <div class="card-flush">
          @for (m of list; track m.id) {
            <button type="button" class="row" [class.opacity-50]="m.status === 'DISABLED'" (click)="selected.set(m)">
              <gg-avatar [name]="m.fullName" [size]="40" />
              <span class="row-main"><span class="row-title block">{{ m.fullName }}{{ m.userId === session.me()?.user?.id ? ' (vous)' : '' }}</span>
                <span class="row-sub block">{{ 'role' | label: m.role }}{{ m.status === 'DISABLED' ? ' · désactivé' : m.lastSeenAt ? ' · vu ' + fmt.when(m.lastSeenAt) : ' · jamais connecté' }}</span></span>
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </button>
          }
        </div>
      } @else { <gg-state kind="loading" /> }
      <button class="btn btn-primary mt-4" (click)="openInvite()"><gg-icon name="plus" [size]="20" />{{ 'members' | label: 'inviteButton' }}</button>
      @if (invitations.data()?.length) {
        <h2 class="section-title">{{ 'members' | label: 'invitations' }}</h2>
        <div class="card-flush">
          @for (i of invitations.data(); track i.id) {
            <div class="row !min-h-14 text-[15px]"><span class="row-main">{{ 'role' | label: i.role }}<span class="row-sub block">{{ i.usedAt ? 'Utilisée par ' + i.usedBy?.name : 'Expire ' + fmt.when(i.expiresAt) }} · {{ 'members.emailStatus' | label: i.emailStatus }}</span></span>
              @if (!i.usedAt && i.link) { <button class="btn btn-ghost" (click)="copy(i.link)">Copier</button> }</div>
          }
        </div>
      }
    </div>

    <gg-sheet [(open)]="inviting" [title]="'members' | label: 'inviteTitle'">
      @if (link()) {
        @if (emailRequested() && emailStatus() === 'NOT_REQUESTED') { <p class="alert alert-info">{{ 'members' | label: 'emailDemoFallback' }}</p> }
        <p class="text-text">Envoyez ce lien à votre associé. Il expire {{ fmt.when(expiresAt()) }} et ne sert qu’une fois.</p>
        @if (emailStatus()) { <p class="hint mt-2">{{ 'members.emailStatus' | label: emailStatus() }}</p> }
        <p class="mt-3 break-all rounded-tile bg-tile p-3 text-[14px]">{{ link() }}</p>
        <div class="mt-4 flex gap-2">
          <button class="btn btn-outline flex-1" (click)="copy(link()!)"><gg-icon name="copy" [size]="20" />Copier</button>
          <a class="btn btn-primary flex-1 !w-auto" [href]="'https://wa.me/?text=' + encode('Rejoins notre élevage sur Guett Gui : ' + link())" target="_blank" rel="noopener"><gg-icon name="share" [size]="20" />WhatsApp</a>
        </div>
      } @else if (emailStatus() === 'PENDING') {
        <p class="alert alert-good">{{ 'members' | label: 'emailQueued' }}</p>
      } @else {
        <span class="label">Rôle</span>
        <gg-segmented [options]="roles" [(value)]="role" label="Rôle" />
        <p class="hint mt-2">{{ role() === 'ADMIN' ? 'Tout, y compris les associés et les paramètres.' : role() === 'MANAGER' ? 'Saisit tout le travail, les ventes et l’argent.' : 'Voit tout, ne modifie rien.' }}</p>
        <div class="mt-4">
          <label class="label" for="invite-email">{{ 'members' | label: 'emailLabel' }}</label>
          <input id="invite-email" class="field" name="invite-email" type="email" autocomplete="email" [(ngModel)]="email" [placeholder]="'members' | label: 'emailPlaceholder'" />
          <p class="hint mt-1 px-1">{{ 'members' | label: 'emailHint' }}</p>
        </div>
        <button class="btn btn-primary mt-4" [disabled]="invite.isPending()" (click)="createLink()">{{ email.trim() ? ('members' | label: 'sendInvitation') : ('members' | label: 'createLink') }}</button>
      }
    </gg-sheet>

    <gg-sheet [open]="!!selected()" (openChange)="!$event && selected.set(null)" [title]="selected()?.fullName ?? ''">
      @if (selected(); as m) {
        <span class="label">Rôle</span>
        <gg-segmented [options]="roles" [value]="m.role" (valueChange)="changeRole(m, $event)" label="Rôle" />
        @if (m.userId !== session.me()?.user?.id) {
          <button class="btn mt-6 w-full" [class.btn-danger]="m.status === 'ACTIVE'" [class.btn-outline]="m.status !== 'ACTIVE'" (click)="toggle(m)">{{ m.status === 'ACTIVE' ? 'Retirer l’accès' : 'Rendre l’accès' }}</button>
          <p class="hint mt-2">Ses saisies restent dans l’historique avec son nom.</p>
        }
      }
    </gg-sheet>
  `,
})
export class MembersPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  private readonly toasts = inject(Toasts);
  protected readonly q = query<Member[]>(() => ['members'], () => '/members');
  protected readonly invitations = query<Invitation[]>(() => ['invitations'], () => '/invitations');
  protected readonly inviting = signal(false);
  protected readonly selected = signal<Member | null>(null);
  protected readonly role = signal<Role | null>('MANAGER');
  protected readonly link = signal<string | null>(null);
  protected readonly emailStatus = signal<Invitation['emailStatus'] | null>(null);
  protected readonly emailRequested = signal(false);
  protected readonly expiresAt = signal('');
  protected email = '';
  protected readonly roles = [{ value: 'MANAGER' as Role, label: 'Gérant' }, { value: 'VIEWER' as Role, label: 'Lecture' }, { value: 'ADMIN' as Role, label: 'Admin' }];
  protected readonly invite = command((api, input: { role: Role; email?: string }) => api.post<Invitation>('/invitations', input), { success: () => 'Invitation créée' });
  private readonly update = command((api, x: { m: Member; role?: Role | null; toggle?: boolean }) => (x.toggle ? api.post(`/members/${x.m.id}/disable`) : api.patch(`/members/${x.m.id}`, { role: x.role }, x.m.meta.version)), { success: () => 'Modifié' });

  openInvite() {
    this.link.set(null);
    this.emailStatus.set(null);
    this.emailRequested.set(false);
    this.email = '';
    this.inviting.set(true);
  }

  createLink() {
    const email = this.email.trim();
    this.invite.mutate({ role: this.role()!, ...(email ? { email } : {}) }, {
      onSuccess: (i) => {
        this.link.set(i.link);
        this.emailStatus.set(i.emailStatus);
        this.emailRequested.set(!!email);
        this.expiresAt.set(i.expiresAt);
      },
    });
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
      this.toasts.show('Lien copié');
    } catch (e) {
      this.toasts.error(e instanceof ApiError ? e.message : 'Copie impossible');
    }
  }
}
