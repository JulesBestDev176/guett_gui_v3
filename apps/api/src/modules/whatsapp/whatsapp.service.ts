import { Injectable, Logger } from '@nestjs/common';
import { loadConfig } from '../../config';
import { DomainError } from '../../core/errors';

const TIMEOUT_MS = 10_000;

/** Envoi de messages WhatsApp par Relayio (`POST /v1/messages/text`, accepté puis mis en file). */
@Injectable()
export class WhatsAppService {
  private readonly log = new Logger('WhatsApp');
  private readonly url = loadConfig().RELAYIO_URL.replace(/\/+$/, '');
  private readonly key = loadConfig().RELAYIO_API_KEY;
  private readonly instance = loadConfig().RELAYIO_INSTANCE_ID;

  constructor() {
    if (!this.key && loadConfig().NODE_ENV === 'production') this.log.warn('RELAYIO_API_KEY absente : les téléphones ne sont pas vérifiés par WhatsApp');
  }

  get enabled(): boolean {
    return !!this.key;
  }

  /** `id` : rejouer le même envoi ne crée pas un second message. Ni le numéro ni le texte ne vont dans les journaux (C-A-12). */
  async sendText(id: string, to: string, text: string): Promise<void> {
    if (!this.key) throw this.unavailable();
    let status: number;
    try {
      const res = await fetch(`${this.url}/v1/messages/text`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': this.key, 'idempotency-key': id, ...(this.instance ? { 'x-instance-id': this.instance } : {}) },
        body: JSON.stringify({ to, text, linkPreview: false }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = res.status;
      if (res.ok) return;
    } catch (e) {
      this.log.warn(`Relayio injoignable : ${e instanceof Error ? e.name : 'erreur'}`);
      throw this.unavailable();
    }
    this.log.warn(`Relayio a refusé un message : ${status}`);
    throw this.unavailable();
  }

  private unavailable() {
    return new DomainError(503, 'SERVICE_UNAVAILABLE', 'WhatsApp ne répond pas pour le moment : réessayez dans quelques minutes');
  }
}
