import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AccessPayload } from './auth.guard';
import { clientIp } from './client-ip';
import { IS_PUBLIC } from './policies';

/**
 * Limite de débit par personne (SEC-5) : l'utilisateur sur les routes connectées, car les opérateurs mobiles
 * font partager une même adresse à beaucoup de monde ; l'adresse du visiteur ailleurs.
 */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  @Inject(JwtService) private readonly jwt!: JwtService;

  protected override async getTracker(req: Request, context?: ExecutionContext): Promise<string> {
    const isPublic = !context || this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()]);
    // Seul un jeton signé par l'API désigne un utilisateur ; absent ou faux, c'est l'adresse qui compte.
    const token = isPublic ? '' : (req.headers.authorization ?? '').replace(/^Bearer /, '');
    const user = await this.jwt.verifyAsync<AccessPayload>(token).then((p) => p.sub, () => null);
    if (user) return `user:${user}`;
    return super.getTracker({ ip: clientIp(req) });
  }
}
