import { Injectable } from '@nestjs/common';
import type { PhoneCodeSent } from '@guettgui/contracts';
import { MARKET_NAMES, type MarketLanguage } from '@guettgui/domain';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { loadConfig } from '../../../config';
import { Clock } from '../../../core/clock';
import { Context } from '../../../core/context';
import { DomainError, unprocessable } from '../../../core/errors';
import { type Db, PrismaService } from '../../../core/prisma.service';
import { WhatsAppService } from '../../whatsapp/whatsapp.service';
import { toE164 } from './phone';

/** `RESET` : mot de passe oublié ; `AD` : publier ou gérer ses annonces. */
type Purpose = 'RESET' | 'AD';

const TTL_MINUTES = 10;
const RESEND_SECONDS = 60;
const MAX_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;
const TEXT: Record<MarketLanguage, (code: string) => string> = {
  fr: (code) => `${MARKET_NAMES.fr} : votre code est ${code}. Il reste valable ${TTL_MINUTES} minutes. Ne le donnez à personne.`,
  ar: (code) => `${MARKET_NAMES.ar}: رمزك هو ${code}. مدة صلاحيته ${TTL_MINUTES} دقائق. لا تعطه لأي شخص.`,
};
const WRONG = () => new DomainError(422, 'VALIDATION_FAILED', 'Code incorrect ou expiré', [{ path: 'code', message: 'Code incorrect ou expiré' }]);

/** Preuve d'un numéro de téléphone par un code WhatsApp (R-PA-1). */
@Injectable()
export class PhoneCodeService {
  constructor(private readonly prisma: PrismaService, private readonly clock: Clock, private readonly whatsapp: WhatsAppService) {}

  get enabled(): boolean {
    return this.whatsapp.enabled;
  }

  async send(raw: string, purpose: Purpose): Promise<PhoneCodeSent> {
    const phone = toE164(raw, loadConfig().MARKET_COUNTRY) ?? unprocessable('VALIDATION_FAILED', 'Numéro de téléphone invalide');
    const answer: PhoneCodeSent = { sent: true, expiresInMinutes: TTL_MINUTES, resendInSeconds: RESEND_SECONDS };
    const now = this.clock.now();
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    // Un verrou par numéro : deux demandes simultanées ne passent pas toutes les deux sous la limite.
    const row = await this.prisma.tx(async (db) => {
      await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${phone}, 0))`;
      const recent = await db.phoneCode.findMany({ where: { phone, createdAt: { gt: new Date(now.getTime() - 3_600_000) } }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
      if (recent.length >= MAX_PER_HOUR) throw new DomainError(429, 'RATE_LIMITED', 'Trop de codes demandés : réessayez dans une heure');
      if (recent[0] && now.getTime() - recent[0].createdAt.getTime() < RESEND_SECONDS * 1000) throw new DomainError(429, 'RATE_LIMITED', 'Un code vient de partir : attendez une minute avant d’en demander un autre');
      return db.phoneCode.create({ data: { phone, purpose, codeHash: this.hash(phone, purpose, code), createdAt: now, expiresAt: new Date(now.getTime() + TTL_MINUTES * 60_000) } });
    });
    const text = TEXT[Context.get().language](code);
    if (purpose === 'RESET') {
      // Même réponse, au même rythme, que le compte existe ou non (SEC-4).
      const known = await this.prisma.user.findUnique({ where: { phone }, select: { id: true } });
      if (known) void this.whatsapp.sendText(row.id, phone, text).catch(() => undefined);
      return answer;
    }
    try {
      await this.whatsapp.sendText(row.id, phone, text);
    } catch (e) {
      // Rien n'est parti : la personne peut redemander un code tout de suite.
      await this.prisma.phoneCode.delete({ where: { id: row.id } });
      throw e;
    }
    return answer;
  }

  /** Vérifie le dernier code envoyé ; chaque essai compte, même faux. Renvoie de quoi le consommer dans la transaction de l'appelant. */
  async check(phone: string, purpose: Purpose, code: string | undefined): Promise<(db: Db) => Promise<void>> {
    const now = this.clock.now();
    const row = code ? await this.prisma.phoneCode.findFirst({ where: { phone, purpose }, orderBy: { createdAt: 'desc' } }) : null;
    if (!row || !code) throw WRONG();
    const open = { id: row.id, usedAt: null, expiresAt: { gt: now } };
    const tried = await this.prisma.phoneCode.updateMany({ where: { ...open, attempts: { lt: MAX_ATTEMPTS } }, data: { attempts: { increment: 1 } } });
    if (!tried.count || !timingSafeEqual(Buffer.from(row.codeHash), Buffer.from(this.hash(phone, purpose, code)))) throw WRONG();
    return async (db) => {
      const used = await db.phoneCode.updateMany({ where: open, data: { usedAt: now } });
      if (!used.count) throw WRONG();
    };
  }

  /** Empreinte à clé : une copie de la base ne permet pas d'essayer le million de codes. */
  private hash(phone: string, purpose: Purpose, code: string): string {
    return createHmac('sha256', loadConfig().JWT_SECRET).update(`${purpose}:${phone}:${code}`).digest('hex');
  }
}
