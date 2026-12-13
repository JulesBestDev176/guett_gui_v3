import { Injectable, inject, signal } from '@angular/core';
import { QueryClient } from '@tanstack/angular-query-experimental';
import type { Table } from 'dexie';
import { Api, ApiError } from '../api/api';

export interface PendingWrite {
  key: string;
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
  private readonly qc = inject(QueryClient);
  private dbPromise: Promise<OutboxDb> | null = null;
  private db(): Promise<OutboxDb> {
    this.dbPromise ??= openDb();
    return this.dbPromise;
  }
  readonly online = signal(navigator.onLine);
  readonly pending = signal<PendingWrite[]>([]);
  readonly syncing = signal(false);

  constructor() {
    addEventListener('online', () => { this.online.set(true); void this.flush(); });
    addEventListener('offline', () => this.online.set(false));
    void this.refresh().then(() => this.flush());
  }

  async refresh(): Promise<void> {
    this.pending.set(await (await this.db()).writes.orderBy('createdAt').toArray());
  }

  /** Envoie tout de suite ; si le réseau manque, met en file et renvoie `queued`. */
  async send<T>(path: string, body: unknown, label: string): Promise<{ queued: true } | { queued: false; result: T }> {
    const key = crypto.randomUUID();
    try {
      return { queued: false, result: await this.api.post<T>(path, body, key) };
    } catch (e) {
      if (e instanceof ApiError && e.offline) {
        await (await this.db()).writes.put({ key, path, body, label, createdAt: new Date().toISOString(), error: null });
        await this.refresh();
        return { queued: true };
      }
      throw e;
    }
  }

  async flush(): Promise<void> {
    if (this.syncing() || !navigator.onLine) return;
    this.syncing.set(true);
    try {
      const db = await this.db();
      for (const w of await db.writes.orderBy('createdAt').toArray()) {
        try {
          await this.api.post(w.path, w.body, w.key);
          await db.writes.delete(w.key);
        } catch (e) {
          if (e instanceof ApiError && e.offline) break;
          await db.writes.update(w.key, { error: e instanceof Error ? e.message : 'Refusé' });
        }
      }
    } finally {
      this.syncing.set(false);
      await this.refresh();
      void this.qc.invalidateQueries();
    }
  }

  async discard(key: string): Promise<void> {
    await (await this.db()).writes.delete(key);
    await this.refresh();
  }
}
