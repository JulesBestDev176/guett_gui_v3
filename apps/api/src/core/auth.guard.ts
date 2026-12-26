import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { loadConfig } from '../config';
import { Context } from './context';
import { DomainError } from './errors';
import { IS_PUBLIC } from './policies';
import { PrismaService } from './prisma.service';

export interface AccessPayload {
  sub: string;
  /** Absent pour un compte d'acheteur, qui n'appartient à aucun élevage (R-BT-1). */
  farm?: string;
}

/**
 * Vérifie le jeton d'accès puis l'adhésion **à chaque requête** : un associé désactivé
 * perd l'accès immédiatement, sans attendre l'expiration du jeton (T0.15).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly jwt: JwtService, private readonly prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    const req = ctx.switchToHttp().getRequest<Request>();
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
      if (isPublic) return true;
      throw new DomainError(401, 'UNAUTHENTICATED', 'Session expirée');
    }
    let payload: AccessPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessPayload>(token);
    } catch {
      if (isPublic) return true;
      throw new DomainError(401, 'UNAUTHENTICATED', 'Session expirée');
    }
    const c = Context.get();
    if (!payload.farm) {
      const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { email: true, phone: true } });
      if (!user) {
        if (isPublic) return true;
        throw new DomainError(401, 'UNAUTHENTICATED', 'Session expirée');
      }
      c.userId = payload.sub;
      c.platformAdmin = this.isPlatformAdmin(user);
      return true;
    }
    const membership = await this.prisma.membership.findUnique({
      where: { farmId_userId: { farmId: payload.farm, userId: payload.sub } },
      select: { role: true, status: true, farm: { select: { marketOnly: true } }, user: { select: { email: true, phone: true } } },
    });
    if (!membership || membership.status !== 'ACTIVE') {
      if (isPublic) return true;
      throw new DomainError(401, 'UNAUTHENTICATED', 'Accès retiré');
    }
    c.userId = payload.sub;
    c.farmId = payload.farm;
    c.role = membership.role;
    c.marketOnly = membership.farm.marketOnly;
    c.platformAdmin = this.isPlatformAdmin(membership.user);
    return true;
  }

  private isPlatformAdmin({ email, phone }: { email: string | null; phone: string | null }): boolean {
    return loadConfig().PLATFORM_ADMINS.some((id) => id === email?.toLowerCase() || id === phone);
  }
}
