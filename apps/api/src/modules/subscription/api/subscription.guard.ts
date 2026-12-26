import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { Context } from '../../../core/context';
import { DomainError } from '../../../core/errors';
import { ALLOW_INACTIVE, IS_PUBLIC, POLICY, type Subject } from '../../../core/policies';
import { SubscriptionFacade } from '../facade';

/** Abonnement terminé ou suspendu : on consulte, on ne saisit plus (R-AB-2). Posé une fois pour toutes les écritures. */
@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly subscriptions: SubscriptionFacade) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets) || this.reflector.getAllAndOverride<boolean>(ALLOW_INACTIVE, targets)) return true;
    // La plateforme, le compte de la personne et la boutique en ligne ne dépendent pas de l'abonnement de l'élevage (ADR 0015).
    const subject = this.reflector.getAllAndOverride<{ subject: Subject } | undefined>(POLICY, targets)?.subject;
    if (subject === 'Platform' || subject === 'Account' || subject === 'Market') return true;
    const status = await this.subscriptions.status(Context.farmId());
    if (status.writable) return true;
    throw new DomainError(402, 'SUBSCRIPTION_INACTIVE', status.state === 'SUSPENDED'
      ? 'L’accès de votre élevage est suspendu : vous pouvez consulter, pas saisir'
      : 'Votre abonnement est terminé : renouvelez-le pour continuer à saisir');
  }
}
