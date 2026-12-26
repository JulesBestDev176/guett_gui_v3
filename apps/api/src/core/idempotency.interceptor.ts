import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { createHash } from 'node:crypto';
import { defer, from, lastValueFrom, type Observable } from 'rxjs';
import { Context } from './context';
import { DomainError } from './errors';
import { IS_PUBLIC } from './policies';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from './prisma.service';

export const IS_STATELESS = 'gg:stateless';
/** POST qui n'écrit rien (dictée, voix) : la clé reste exigée, mais la réponse n'est pas gardée en base. */
export const Stateless = () => SetMetadata(IS_STATELESS, true);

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
    if (this.reflector.getAllAndOverride<boolean>(IS_STATELESS, [ctx.getHandler(), ctx.getClass()])) return next.handle();
    const userId = Context.userId();
    const hash = createHash('sha256').update(`${req.method} ${req.originalUrl} ${JSON.stringify(req.body ?? null)}`).digest('hex');
    const res = ctx.switchToHttp().getResponse<Response>();

    const farmId = Context.maybe()?.farmId ?? null;
    return defer(() => from(this.perform(next, res, { userId, key, farmId, requestHash: hash })));
  }

  private async perform(next: CallHandler, res: Response, scope: { userId: string; key: string; farmId: string | null; requestHash: string }) {
    const where = { userId_key: { userId: scope.userId, key: scope.key } };
    const reserved = await this.prisma.idempotencyKey.createMany({
      data: { ...scope, statusCode: 0 },
      skipDuplicates: true,
    });
    if (!reserved.count) {
      const previous = await this.prisma.idempotencyKey.findUnique({ where });
      if (!previous || previous.farmId !== scope.farmId || previous.requestHash !== scope.requestHash) {
        throw new DomainError(409, 'IDEMPOTENCY_CONFLICT', 'Cette clé a déjà servi pour une autre requête');
      }
      if (!previous.statusCode) {
        throw new DomainError(409, 'IDEMPOTENCY_CONFLICT', 'Cette saisie est en cours ou son résultat reste à vérifier');
      }
      res.status(previous.statusCode);
      return previous.response;
    }

    let body: unknown;
    try {
      body = await lastValueFrom(next.handle(), { defaultValue: undefined });
    } catch (error) {
      // En cas de résultat incertain, conserver la réservation protège contre une seconde écriture.
      if (error instanceof DomainError && error.status < 500) {
        await this.prisma.idempotencyKey.delete({ where });
      }
      throw error;
    }
    await this.prisma.idempotencyKey.update({
      where,
      data: {
        statusCode: res.statusCode || 201,
        response: body == null ? Prisma.JsonNull : JSON.parse(JSON.stringify(body)),
      },
    });
    return body;
  }
}
