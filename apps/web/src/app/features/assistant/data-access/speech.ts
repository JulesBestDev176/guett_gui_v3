import { Injectable, computed, inject, signal } from '@angular/core';
import type { Speech as SpokenAudio, Transcription, VoiceStatus } from '@guettgui/contracts';
import { Api } from '../../../core/api/api';
import { record, toBase64, type Recording } from './recorder';
import type { SpokenLang } from './phrases';
import { tidyWolof } from './wolof-ear';

/** Sous-ensemble de la Web Speech API utilisé ici (absent des types du DOM). */
interface Recognition {
  lang: string;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionClass = new () => Recognition;
type HearError = 'denied' | 'failed' | null;

const VOICE_KEY = 'gg.assistant-muted';
const NO_VOICE: VoiceStatus = { listens: [], speaks: [] };

/**
 * Oreille et voix de l'assistant. Le service vocal de l'élevage (modèles Hugging Face) passe d'abord ;
 * à défaut, le français et l'arabe utilisent la dictée et la voix du navigateur. Le wolof n'existe que dans le service.
 */
@Injectable({ providedIn: 'root' })
export class Speech {
  private readonly api = inject(Api);
  private readonly recognitionClass = (() => {
    const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
    return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
  })();
  private readonly server = signal<VoiceStatus>(NO_VOICE);
  readonly lang = signal<SpokenLang>('fr');
  private readonly byServer = computed(() => (this.server().listens as SpokenLang[]).includes(this.lang()));
  readonly canListen = computed(() => this.byServer() || (this.lang() !== 'wo' && this.recognitionClass !== null));
  readonly speaking = signal(false);
  readonly muted = signal(localStorage.getItem(VOICE_KEY) === '1');
  private dictation: Recognition | null = null;
  private recording: Recording | null = null;
  private player: AudioContext | null = null;
  /** Change à chaque écoute ou parole : une réponse en retard est ignorée. */
  private turn = 0;

  async connect() {
    this.server.set(await this.api.get<VoiceStatus>('/assistant/voice').catch(() => NO_VOICE));
  }

  setMuted(muted: boolean) {
    this.muted.set(muted);
    if (muted) {
      localStorage.setItem(VOICE_KEY, '1');
      this.hush();
    } else localStorage.removeItem(VOICE_KEY);
  }

  /** Écoute une phrase. `heard` suit la dictée ; `thinking` signale la fin de l'écoute avant la transcription. */
  async listen(locale: string, heard: (text: string) => void, thinking: () => void): Promise<{ text: string; error: HearError }> {
    this.cancel();
    this.hush();
    return this.byServer() ? this.listenByServer(thinking) : this.listenByBrowser(locale, heard);
  }

  private async listenByServer(thinking: () => void): Promise<{ text: string; error: HearError }> {
    const turn = ++this.turn;
    try {
      const recording = await record();
      if (turn !== this.turn) recording.cancel();
      else this.recording = recording;
      const sound = await recording.done;
      if (turn !== this.turn || !sound) return { text: '', error: null };
      this.recording = null;
      thinking();
      const { text } = await this.api.post<Transcription>('/assistant/transcriptions', { language: this.lang(), audio: await toBase64(sound) });
      return { text: turn !== this.turn ? '' : this.lang() === 'wo' ? tidyWolof(text) : text, error: null };
    } catch (e) {
      return { text: '', error: e instanceof DOMException && e.name === 'NotAllowedError' ? 'denied' : 'failed' };
    }
  }

  private listenByBrowser(locale: string, heard: (text: string) => void): Promise<{ text: string; error: HearError }> {
    return new Promise((resolve) => {
      if (!this.recognitionClass) return resolve({ text: '', error: 'failed' });
      const r = new this.recognitionClass();
      let text = '';
      let error: HearError = null;
      r.lang = locale;
      r.interimResults = true;
      r.onresult = (e) => {
        text = Array.from(e.results, (x) => x[0]?.transcript ?? '').join(' ').trim();
        heard(text);
      };
      r.onerror = (e) => {
        if (e.error !== 'no-speech' && e.error !== 'aborted') error = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : 'failed';
      };
      r.onend = () => {
        const mine = this.dictation === r;
        if (mine) this.dictation = null;
        resolve(mine ? { text, error } : { text: '', error: null });
      };
      this.dictation = r;
      try {
        r.start();
      } catch {
        this.dictation = null;
        resolve({ text: '', error: 'failed' });
      }
    });
  }

  /** Fin de phrase demandée : l'écoute rend ce qu'elle a compris. */
  finish() {
    this.dictation?.stop();
    this.recording?.finish();
  }

  cancel() {
    this.turn++;
    const dictation = this.dictation;
    this.dictation = null;
    dictation?.abort();
    this.recording?.cancel();
    this.recording = null;
  }

  /** Dit une phrase ; rend `true` si elle a été dite jusqu'au bout. */
  async say(text: string, locale: string): Promise<boolean> {
    this.hush();
    if (this.muted() || !text) return false;
    if ((this.server().speaks as SpokenLang[]).includes(this.lang())) return this.sayByServer(text);
    // Aucun téléphone n'a de voix wolof : une voix française le rendrait incompréhensible.
    if (this.lang() === 'wo' || !('speechSynthesis' in window)) return false;
    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = locale;
      u.onstart = () => this.speaking.set(true);
      u.onend = () => { this.speaking.set(false); resolve(true); };
      u.onerror = () => { this.speaking.set(false); resolve(false); };
      speechSynthesis.speak(u);
    });
  }

  private async sayByServer(text: string): Promise<boolean> {
    const turn = ++this.turn;
    try {
      const { audio } = await this.api.post<SpokenAudio>('/assistant/speech', { language: this.lang(), text });
      if (turn !== this.turn) return false;
      const player = (this.player ??= new AudioContext());
      await player.resume();
      const source = player.createBufferSource();
      source.buffer = await player.decodeAudioData(Uint8Array.from(atob(audio), (c) => c.charCodeAt(0)).buffer);
      source.connect(player.destination);
      if (turn !== this.turn) return false;
      this.speaking.set(true);
      return await new Promise((resolve) => {
        source.onended = () => { this.speaking.set(false); resolve(turn === this.turn); };
        source.start();
      });
    } catch {
      return false;
    }
  }

  hush() {
    this.turn++;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (this.player) {
      void this.player.close();
      this.player = null;
    }
    this.speaking.set(false);
  }
}
