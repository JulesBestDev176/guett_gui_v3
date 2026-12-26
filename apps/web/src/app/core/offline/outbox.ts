import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { QueryClient } from '@tanstack/angular-query-experimental';
import type { Me } from '@guettgui/contracts';
import type { Table } from 'dexie';
import { Session } from '../auth/session';
import { Api, ApiError } from '../api/api';

export interface PendingWrite {
  key: string;
  owner?: string;
  path: string;
  body: unknown;
  label: string;
  createdAt: string;
  error: string | null;
}

type OutboxDb = { writes: Table<PendingWrite, string> };

/** Dexie n'est chargé qu'au premier usage de la file (hors du bundle initial). */
async function openDb(): Promise<OutboxDb> {
  const { default: Dexie } = await import('dexie');
  const db = new Dexie('guettgui-outbox');
  db.version(1).stores({ writes: 'key, createdAt' });
  return db as unknown as OutboxDb;
}

/**
 * File d'envoi hors ligne (doc 05 §7) : la saisie est gardée sur le téléphone puis
 * rejouée avec la même Idempotency-Key, donc jamais comptée deux fois.
 */
@Injectable({ providedIn: 'root' })
export class Outbox {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly entries = signal<PendingWrite[]>([]);
  private readonly owner = computed(() => {
    const me = this.session.me();
    return me ? JSON.stringify([me.user.id, me.farm.id]) : null;
  });
  private readonly qc = inject(QueryClient);
  private dbPromise: Promise<OutboxDb> | null = null;
  private db(): Promise<OutboxDb> {
    this.dbPromise ??= openDb();
    return this.dbPromise;
  }
  readonly online = signal(navigator.onLine);
  readonly pending = computed(() => this.entries().filter((item) => item.owner === this.owner()));
  readonly syncing = signal(false);
  readonly quarantined = computed(() => this.entries().filter((item) => !item.owner).length);

  constructor() {
    addEventListener('online', () => { this.online.set(true); void this.flush(); });
    addEventListener('offline', () => this.online.set(false));
    void this.refresh();
    effect(() => {
      if (this.owner() && this.api.accessToken) untracked(() => void this.flush());
    });
  }

  async refresh(): Promise<void> {
    this.entries.set(await (await this.db()).writes.orderBy('createdAt').toArray());
  }

  /** Envoie tout de suite ; si le réseau manque, met en file et renvoie `queued`. */
  async send<T>(path: string, body: unknown, label: string): Promise<{ queued: true } | { queued: false; result: T }> {
    const key = crypto.randomUUID();
    const owner = this.owner();
    try {
      return { queued: false, result: await this.api.post<T>(path, body, key, true) };
    } catch (e) {
      if (e instanceof ApiError && e.offline && owner) {
        await (await this.db()).writes.put({ key, owner, path, body, label, createdAt: new Date().toISOString(), error: null });
        await this.refresh();
        void navigator.storage?.persist().catch(() => false);
        return { queued: true };
      }
      throw e;
    }
  }

  async flush(): Promise<void> {
    const owner = this.owner();
    const token = this.api.accessToken;
    if (!owner || !token || this.syncing() || !navigator.onLine) return;
    this.syncing.set(true);
    try {
      const db = await this.db();
      const queue = (await db.writes.orderBy('createdAt').toArray()).filter((write) => write.owner === owner);
      if (!queue.length) return;
      const me = await this.api.get<Me>('/me', undefined, true).catch(() => null);
      if (!me || JSON.stringify([me.user.id, me.farm.id]) !== owner || me.subscription?.writable === false) return;
      for (const w of queue) {
        if (this.owner() !== owner || this.api.accessToken !== token) break;
        try {
          await this.api.post(w.path, w.body, w.key, true);
          await db.writes.delete(w.key);
        } catch (e) {
          // Abonnement terminé : la saisie attend le renouvellement, elle n'est pas en erreur (R-AB-2).
          if (e instanceof ApiError && (e.offline || e.status === 401 || e.code === 'SUBSCRIPTION_INACTIVE')) break;
          await db.writes.update(w.key, { error: e instanceof Error ? e.message : 'Refusé' });
        }
      }
    } finally {
      this.syncing.set(false);
      await this.refresh();
      void this.qc.invalidateQueries();
    }
  }

  allowLogout(): boolean {
    return !this.pending().length || confirm('Des saisies attendent encore leur envoi. Elles resteront liées à votre compte sur cet appareil. Se déconnecter ?');
  }

  async discard(key: string): Promise<void> {
    const writes = (await this.db()).writes;
    const item = await writes.get(key);
    if (item?.owner && item.owner === this.owner()) await writes.delete(key);
    await this.refresh();
  }
}
