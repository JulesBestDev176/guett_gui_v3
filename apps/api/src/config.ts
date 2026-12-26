import { z } from 'zod';

/** Configuration lue une seule fois et validée au démarrage (C-A-13) : le service refuse de démarrer si elle est invalide. */
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
  RESEND_API_KEY: z.string().min(1),
  EMAIL_FROM: z.string().email(),
  EMAIL_OUTBOX_ENCRYPTION_KEY: z.string().min(1)
    .refine((value) => {
      const key = Buffer.from(value, 'base64');
      return key.length === 32 && key.toString('base64') === value;
    }, 'EMAIL_OUTBOX_ENCRYPTION_KEY doit être une clé base64 canonique de 32 octets')
    .transform((value) => Buffer.from(value, 'base64')),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).default(900),
  /** Durée de validité d'une invitation (R-M-3, 72 h par défaut). */
  INVITATION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(72),
  /** Multiplie les limites anti-abus des routes d'authentification (1 en production ; élevé seulement pour les tests d'intégration). */
  AUTH_THROTTLE_FACTOR: z.coerce.number().int().min(1).max(1000).default(1),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  WEB_ORIGIN: z.string().default('http://localhost:4200'),
  PUBLIC_APP_URL: z.string().url().default('http://localhost:4200'),
  /**
   * Proxys de confiance devant l'API (réglage Express `trust proxy`) : nombre de sauts ou liste d'adresses.
   * Indispensable derrière Coolify (Traefik) + Caddy pour que la limite de débit vise l'IP réelle du client (SEC-5).
   */
  TRUST_PROXY: z.string().default('loopback').transform((v) => (/^\d+$/.test(v) ? Number(v) : v === 'true' ? true : v === 'false' ? false : v)),
  /** Adresse interne du service vocal (apps/voice). Absente : l'assistant se passe d'écoute et de voix serveur (ADR 0013). */
  VOICE_URL: z.string().optional().transform((v) => v || undefined).pipe(z.string().url().optional()),
  /** Jeton partagé avec le service vocal, nécessaire s'il a une adresse publique. */
  VOICE_TOKEN: z.string().optional().transform((v) => v || undefined),
  /**
   * Administrateurs de la plateforme (ADR 0014) : e-mails ou téléphones E.164 de comptes déjà inscrits, séparés par des virgules.
   * Vide : personne n'accède aux routes /platform. Ne se donne jamais depuis l'application.
   */
  PLATFORM_ADMINS: z.string().default('').transform((v) => v.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)),
  /** Pays du site d'annonces (ADR 0016) : devise, régions et format des numéros en découlent. */
  MARKET_COUNTRY: z.string().length(2).default('SN'),
  /** Relayio envoie les codes et les avis par WhatsApp (ADR 0016). Sans clé, l'administration vérifie les numéros à la main et le mot de passe oublié passe par l'e-mail. */
  RELAYIO_URL: z.string().url().default('https://app-relayio.assanediallo.com'),
  RELAYIO_API_KEY: z.string().optional().transform((v) => v || undefined),
  /** Numéro WhatsApp d'envoi, sous l'identifiant de session que Relayio lui donne (`ses_…`). */
  RELAYIO_INSTANCE_ID: z.string().optional().transform((v) => v || undefined),
  /** Stockage objet compatible S3 (MinIO) des photos d'annonces. Sans adresse, seau et clés, elles restent dans la base. */
  S3_ENDPOINT: z.string().optional().transform((v) => v || undefined).pipe(z.string().url().optional()),
  S3_BUCKET: z.string().optional().transform((v) => v || undefined),
  S3_REGION: z.string().default('us-east-1').transform((v) => v || 'us-east-1'),
  S3_ACCESS_KEY_ID: z.string().optional().transform((v) => v || undefined),
  S3_SECRET_ACCESS_KEY: z.string().optional().transform((v) => v || undefined),
  /** `true` : le seau est dans le chemin (MinIO) ; `false` : dans le nom d'hôte. */
  S3_FORCE_PATH_STYLE: z.string().default('true').transform((v) => v !== 'false'),
  /** Antivirus ClamAV (clamd) sur le réseau interne. Sans adresse, les photos sont réécrites mais pas analysées. */
  CLAMAV_HOST: z.string().optional().transform((v) => v || undefined),
  CLAMAV_PORT: z.string().default('3310').transform((v) => Number(v || '3310')).pipe(z.number().int().min(1).max(65_535)),
  EXPOSE_OPENAPI: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
});

export type AppConfig = z.infer<typeof schema>;

let cached: AppConfig | null = null;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (cached) return cached;
  const r = schema.safeParse(env);
  if (!r.success) {
    const issues = r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Configuration invalide : ${issues}`);
  }
  cached = r.data;
  return cached;
}

export function resetConfigForTests(): void {
  cached = null;
}
