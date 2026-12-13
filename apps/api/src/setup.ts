import type { INestApplication } from '@nestjs/common';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { json } from 'express';
import helmet from 'helmet';
import { loadConfig } from './config';

/** Réglages HTTP communs à l'application et aux tests d'intégration (SEC-9, SEC-10). */
export function configureApp(app: INestApplication): void {
  const cfg = loadConfig();
  (app.getHttpAdapter().getInstance() as { set(k: string, v: unknown): void }).set('trust proxy', cfg.TRUST_PROXY);
  app.setGlobalPrefix('api/v1');
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }, crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(compression());
  app.enableCors({ origin: cfg.WEB_ORIGIN.split(','), credentials: true, exposedHeaders: ['X-Request-Id', 'ETag'] });
  app.enableShutdownHooks();
}

