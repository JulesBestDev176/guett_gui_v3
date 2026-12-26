import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AbilityBuilder, createMongoAbility, type MongoAbility } from '@casl/ability';
import type { Me, Role } from '@guettgui/contracts';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { Api } from '../api/api';
import { TokenStore, signedOut } from './token.store';

export type Action = 'read' | 'create' | 'update' | 'manage';
export type Subject = 'all' | 'Farm' | 'Member' | 'Breed' | 'Incubator' | 'Housing' | 'Price' | 'Customer' | 'Money' | 'Operation';
export type AppAbility = MongoAbility<[Action, Subject]>;

/** Droits par rôle (doc 04 §3) : l'interface masque, l'API refuse. */
export function abilityFor(role: Role | null): AppAbility {
  const { can, build } = new AbilityBuilder<AppAbility>(createMongoAbility);
  if (role === 'ADMIN') can('manage', 'all');
  if (role === 'MANAGER') {
    can('read', 'all');
    can(['create', 'update'], ['Operation', 'Customer', 'Money']);
  }
  if (role === 'VIEWER') can('read', ['Operation', 'Customer', 'Breed', 'Incubator', 'Housing', 'Price', 'Money']);
  return build();
}

@Injectable({ providedIn: 'root' })
export class Session {
  private readonly api = inject(Api);
  private readonly tokens = inject(TokenStore);
  private readonly router = inject(Router);
  private readonly qc = inject(QueryClient);

  readonly me = signal<Me | null>(null);
  readonly role = computed(() => this.me()?.role ?? null);
  readonly ability = computed(() => abilityFor(this.role()));
  readonly farm = computed(() => this.me()?.farm ?? null);
  readonly firstName = computed(() => this.me()?.user.fullName.split(' ')[0] ?? '');
  /** Abonnement terminé ou suspendu : tout se consulte, rien ne se saisit (R-AB-2). */
  readonly locked = computed(() => this.me()?.subscription?.writable === false);
  readonly canWrite = computed(() => !this.locked() && (this.role() === 'ADMIN' || this.role() === 'MANAGER'));
  readonly isAdmin = computed(() => this.role() === 'ADMIN');

  can(action: Action, subject: Subject): boolean {
    return this.ability().can(action, subject);
  }

  /** Charge le profil ; tente un rafraîchissement silencieux si le jeton manque. */
  async restore(): Promise<boolean> {
    if (signedOut()) return false;
    if (this.me()) return true;
    try {
      if (!this.tokens.token()) {
        const r = await this.api.post<{ accessToken: string }>('/auth/refresh');
        this.tokens.set(r.accessToken);
      }
      this.me.set(await this.api.get<Me>('/me'));
      return true;
    } catch {
      this.tokens.set(null);
      return false;
    }
  }

  async reload(): Promise<void> {
    this.me.set(await this.api.get<Me>('/me'));
  }

  async login(identifier: string, password: string): Promise<void> {
    const r = await this.api.post<{ accessToken: string }>('/auth/login', { identifier, password });
    this.tokens.set(r.accessToken);
    this.me.set(await this.api.get<Me>('/me'));
    this.tokens.markSignedIn();
  }

  async adopt(accessToken: string): Promise<void> {
    this.tokens.set(accessToken);
    this.qc.clear();
    this.me.set(await this.api.get<Me>('/me'));
    this.tokens.markSignedIn();
  }

  async logout(): Promise<void> {
    this.tokens.markSignedOut();
    try {
      await this.api.post('/auth/logout');
    } catch {
      // Le cookie peut subsister hors ligne. La restauration automatique reste bloquée.
    } finally {
      this.tokens.set(null);
      this.me.set(null);
      this.qc.clear();
      await this.router.navigateByUrl('/connexion');
    }
  }
}
