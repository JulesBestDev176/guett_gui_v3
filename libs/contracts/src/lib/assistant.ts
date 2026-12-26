import { z } from 'zod';

/** Langues que l'assistant écoute et parle. */
export const SPOKEN_LANGUAGES = ['fr', 'wo'] as const;
export type SpokenLanguage = (typeof SPOKEN_LANGUAGES)[number];

/** Ce que le service vocal sait faire ; listes vides s'il n'est pas installé. */
export interface VoiceStatus {
  listens: SpokenLanguage[];
  speaks: SpokenLanguage[];
}

/** Son WAV 16 kHz mono en base64 : vingt secondes au plus. */
export const transcriptionInput = z.object({
  language: z.enum(SPOKEN_LANGUAGES),
  audio: z.string().min(100).max(900_000).regex(/^[A-Za-z0-9+/]+={0,2}$/, 'Son attendu en base64'),
}).strict();
export type TranscriptionInput = z.infer<typeof transcriptionInput>;

export interface Transcription {
  text: string;
}

export const speechInput = z.object({
  language: z.enum(SPOKEN_LANGUAGES),
  text: z.string().trim().min(1).max(400),
}).strict();
export type SpeechInput = z.infer<typeof speechInput>;

/** Son WAV en base64. */
export interface Speech {
  audio: string;
}
