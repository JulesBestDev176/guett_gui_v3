import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { createHash } from 'node:crypto';
import { from, mergeMap, of, type Observable } from 'rxjs';
import { Context } from './context';
import { DomainError } from './errors';
import { IS_PUBLIC } from './policies';
import { PrismaService } from './prisma.service';

/**
 * Tout POST authentifié exige `Idempotency-Key` (C-A-4) : un rejeu (réseau coupé, file hors ligne)
 * renvoie la réponse déjà produite au lieu de refaire l'opération (R-T-4, REL-5).
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector, private readonly prisma: PrismaService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<Request>();
    if (req.method !== 'POST' || this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()])) return next.handle();
    const key = req.header('idempotency-key');
    if (!key || key.length > 100) throw new DomainError(400, 'VALIDATION_FAILED', 'En-tête Idempotency-Key manquant');
    const userId = Context.userId();
    const hash = createHash('sha256').update(`${req.method} ${req.originalUrl} ${JSON.stringify(req.body ?? null)}`).digest('hex');
    const res = ctx.switchToHttp().getResponse<Response>();

    return from(this.prisma.idempotencyKey.findUnique({ where: { userId_key: { userId, key } } })).pipe(
      mergeMap((prev) => {
        if (prev) {
          if (prev.requestHash !== hash) throw new DomainError(409, 'IDEMPOTENCY_CONFLICT', 'Cette clé a déjà servi pour une autre requête');
          res.status(prev.statusCode);
          return of(prev.response);
        }
        return next.handle().pipe(
          mergeMap((body: unknown) =>
            from(
              this.prisma.idempotencyKey
                .create({ data: { userId, key, farmId: Context.maybe()?.farmId ?? null, requestHash: hash, statusCode: res.statusCode || 201, response: (body ?? null) as never } })
                .catch(() => undefined)
                .then(() => body),
            ),
          ),
        );
      }),
    );
  }
}
