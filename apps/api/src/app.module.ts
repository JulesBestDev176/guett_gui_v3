import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import type { NextFunction, Request, Response } from 'express';
import type { IncomingMessage } from 'node:http';
import { loadConfig } from './config';
import { AuthGuard } from './core/auth.guard';
import { ClientThrottlerGuard } from './core/client-throttler.guard';
import { Context } from './core/context';
import { CoreModule } from './core/core.module';
import { IdempotencyInterceptor } from './core/idempotency.interceptor';
import { PoliciesGuard } from './core/policies';
import { ProblemFilter } from './core/problem.filter';
import { requestId as identify, requestLog, responseLog } from './core/request-log';
import { marketLanguage } from '@guettgui/domain';
import { HealthController } from './health.controller';
import { IdentityModule } from './modules/identity/identity.module';
import { SubscriptionGuard } from './modules/subscription/api/subscription.guard';
import { SubscriptionModule } from './modules/subscription/subscription.module';
import { FEATURE_MODULES } from './modules';

/** Contexte de requête (requestId, If-Match) ouvert avant les gardes. */
function contextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const requestId = identify(req);
  res.setHeader('X-Request-Id', requestId);
  const ifMatch = req.header('if-match');
  const version = ifMatch ? Number(ifMatch.replace(/"/g, '')) : NaN;
  Context.run({ requestId, userId: null, farmId: null, role: null, ifMatch: Number.isFinite(version) ? version : null, language: marketLanguage(req.header('x-language')) }, next);
}

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: loadConfig().NODE_ENV === 'production' ? 'info' : 'debug',
        transport: loadConfig().NODE_ENV === 'development' ? { target: 'pino-pretty', options: { singleLine: true } } : undefined,
        genReqId: (req: IncomingMessage) => identify(req),
        // Aucune donnée personnelle ni secret dans les journaux (C-A-12).
        serializers: { req: requestLog, res: responseLog },
        autoLogging: { ignore: (req) => req.url === '/api/v1/health' },
      },
    }),
    ThrottlerModule.forRoot([
      { name: 'default', ttl: 60_000, limit: 300 },
      { name: 'auth', ttl: 60_000, limit: 1000 },
    ]),
    CoreModule,
    SubscriptionModule,
    IdentityModule,
    ...FEATURE_MODULES,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_FILTER, useClass: ProblemFilter },
    { provide: APP_GUARD, useClass: ClientThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PoliciesGuard },
    { provide: APP_GUARD, useClass: SubscriptionGuard },
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(contextMiddleware).forRoutes('*');
  }
}
