import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AdAccess, AdCodeSent } from '@guettgui/contracts';
import { loadConfig } from '../../../config';
import { Clock } from '../../../core/clock';
import { Context } from '../../../core/context';
import { DomainError } from '../../../core/errors';
import { PrismaService } from '../../../core/prisma.service';
import { IdentityFacade } from '../../identity/facade';
import { AdSettingsService } from './ad-settings.service';

const TTL_SECONDS = 24 * 3600;
export interface Advertiser {
  phone: string;
  verified: boolean;
}

/** L'annonceur n'a pas de compte : un code WhatsApp prouve son numéro pour une journée (R-PA-1). */
@Injectable()
export class AdAccessService {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService, private readonly clock: Clock, private readonly identity: IdentityFacade, private readonly settings: AdSettingsService) {}

  /** Autre clé que celle des sessions : ce jeton n'ouvre jamais un compte, et l'inverse non plus. */
  private get secret() {
    return `${loadConfig().JWT_SECRET}:advertiser`;
  }

  async send(raw: string): Promise<AdCodeSent> {
    const phone = this.settings.phone(raw);
    await this.assertAllowed(phone);
    try {
      return await this.identity.sendAdCode(phone);
    } catch (e) {
      // WhatsApp en panne : la personne peut publier, l'administration vérifiera le numéro avant la mise en ligne.
      if (e instanceof DomainError && e.code === 'SERVICE_UNAVAILABLE') return { sent: false, access: await this.issue({ phone, verified: false }) };
      throw e;
    }
  }

  async open(raw: string, code: string): Promise<AdAccess> {
    const phone = this.settings.phone(raw);
    await this.assertAllowed(phone);
    const consume = await this.identity.checkAdCode(phone, code);
    await this.prisma.tx(async (db) => {
      await consume(db);
      await db.classifiedAd.updateMany({ where: { phone, phoneVerifiedAt: null }, data: { phoneVerifiedAt: this.clock.now() } });
      // Ses prochains messages suivent la langue qu'il lit aujourd'hui (R-PA-13).
      await db.classifiedAd.updateMany({ where: { phone }, data: { language: Context.get().language } });
    });
    return this.issue({ phone, verified: true });
  }

  private async issue(who: Advertiser): Promise<AdAccess> {
    const token = await this.jwt.signAsync({ ...who }, { secret: this.secret, expiresIn: TTL_SECONDS });
    return { ...who, token, expiresAt: new Date(this.clock.now().getTime() + TTL_SECONDS * 1000).toISOString() };
  }

  /** Annonceur du jeton présenté ; `manage` : il doit avoir prouvé son numéro. */
  async read(token: string | undefined, manage = true): Promise<Advertiser> {
    let who: Advertiser;
    try {
      who = await this.jwt.verifyAsync<Advertiser>(token ?? '', { secret: this.secret });
    } catch {
      throw new DomainError(401, 'UNAUTHENTICATED', 'Redonnez votre numéro pour continuer');
    }
    if (manage && !who.verified) throw new DomainError(403, 'FORBIDDEN', 'Demandez un code WhatsApp pour gérer vos annonces');
    return { phone: who.phone, verified: who.verified };
  }

  async assertAllowed(phone: string): Promise<void> {
    if (await this.prisma.blockedPhone.findFirst({ where: { phone, liftedAt: null }, select: { phone: true } })) throw new DomainError(403, 'FORBIDDEN', 'Ce numéro ne peut plus publier : écrivez-nous depuis la page Aide');
  }
}
