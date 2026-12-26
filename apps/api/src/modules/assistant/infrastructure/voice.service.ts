import { Injectable, Logger } from '@nestjs/common';
import type { Speech, SpeechInput, Transcription, TranscriptionInput, VoiceStatus } from '@guettgui/contracts';
import { loadConfig } from '../../../config';
import { DomainError } from '../../../core/errors';

const STATUS_TIMEOUT_MS = 2_000;
const WORK_TIMEOUT_MS = 45_000;
const NO_VOICE: VoiceStatus = { listens: [], speaks: [] };

/** Client du service vocal Python, joignable seulement sur le réseau interne. */
@Injectable()
export class VoiceService {
  private readonly log = new Logger('Voice');
  private readonly token = loadConfig().VOICE_TOKEN;
  private readonly url = loadConfig().ASSISTANT_ENABLED ? loadConfig().VOICE_URL?.replace(/\/+$/, '') : undefined;

  /** Service absent ou en cours de démarrage : listes vides, l'application se passe de lui. */
  async status(): Promise<VoiceStatus> {
    if (!this.url) return NO_VOICE;
    try {
      const { listens, speaks } = await this.call<VoiceStatus>('/health', STATUS_TIMEOUT_MS);
      return { listens, speaks };
    } catch {
      return NO_VOICE;
    }
  }

  transcribe(input: TranscriptionInput): Promise<Transcription> {
    return this.call('/transcriptions', WORK_TIMEOUT_MS, input);
  }

  speak(input: SpeechInput): Promise<Speech> {
    return this.call('/speech', WORK_TIMEOUT_MS, input);
  }

  private async call<T>(path: string, timeoutMs: number, body?: unknown): Promise<T> {
    if (!this.url) throw this.unavailable();
    let res: Response;
    try {
      res = await fetch(this.url + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'content-type': 'application/json', ...(this.token ? { authorization: `Bearer ${this.token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return (await res.json()) as T;
    } catch (e) {
      this.log.warn(`Service vocal injoignable (${path}) : ${e instanceof Error ? e.message : 'erreur'}`);
      throw this.unavailable();
    }
    if (res.status === 422) throw new DomainError(422, 'VALIDATION_FAILED', 'Son illisible');
    this.log.warn(`Service vocal en erreur (${path}) : ${res.status}`);
    throw this.unavailable();
  }

  private unavailable() {
    return new DomainError(503, 'SERVICE_UNAVAILABLE', 'La voix de l’assistant est indisponible pour le moment');
  }
}
