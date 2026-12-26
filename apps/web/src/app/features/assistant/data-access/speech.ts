import { Injectable, signal } from '@angular/core';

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

const VOICE_KEY = 'gg.assistant-muted';

/** Voix du téléphone : écoute par le service de dictée du navigateur, réponse par sa synthèse vocale. */
@Injectable({ providedIn: 'root' })
export class Speech {
  private readonly recognitionClass = (() => {
    const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
    return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
  })();
  readonly canListen = this.recognitionClass !== null;
  readonly speaking = signal(false);
  readonly muted = signal(localStorage.getItem(VOICE_KEY) === '1');
  private current: Recognition | null = null;

  setMuted(muted: boolean) {
    this.muted.set(muted);
    if (muted) {
      localStorage.setItem(VOICE_KEY, '1');
      this.hush();
    } else localStorage.removeItem(VOICE_KEY);
  }

  /** Écoute une phrase. `heard` suit la dictée ; `done` reçoit la phrase finale, ou une erreur. */
  listen(lang: string, heard: (text: string) => void, done: (text: string, error: 'denied' | 'failed' | null) => void): void {
    if (!this.recognitionClass) return done('', 'failed');
    this.cancel();
    this.hush();
    const r = new this.recognitionClass();
    let text = '';
    let error: 'denied' | 'failed' | null = null;
    r.lang = lang;
    r.interimResults = true;
    r.onresult = (e) => {
      text = Array.from(e.results, (x) => x[0]?.transcript ?? '').join(' ').trim();
      heard(text);
    };
    r.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') error = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : 'failed';
    };
    r.onend = () => {
      if (this.current !== r) return;
      this.current = null;
      done(text, error);
    };
    this.current = r;
    try {
      r.start();
    } catch {
      this.current = null;
      done('', 'failed');
    }
  }

  /** Fin de phrase : la dictée rend ce qu'elle a compris. */
  finish() {
    this.current?.stop();
  }

  cancel() {
    const r = this.current;
    this.current = null;
    r?.abort();
  }

  say(text: string, lang: string) {
    this.hush();
    if (this.muted() || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.onstart = () => this.speaking.set(true);
    u.onend = u.onerror = () => this.speaking.set(false);
    speechSynthesis.speak(u);
  }

  hush() {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    this.speaking.set(false);
  }
}
