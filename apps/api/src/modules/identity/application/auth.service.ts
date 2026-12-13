import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AcceptInvitationInput, LoginInput, RegisterInput } from '@guettgui/contracts';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { loadConfig } from '../../../config';
import { AuditService } from '../../../core/audit.service';
import { Clock } from '../../../core/clock';
import { DomainError } from '../../../core/errors';
import { type Db, PrismaService } from '../../../core/prisma.service';
import { STARTER_AGE_BRACKETS, STARTER_CHANNELS, STARTER_FARM_SETTINGS } from '../infrastructure/starter-values';
import { STARTER_EGG_SETTINGS } from '@guettgui/domain';
import { isEmail, toE164 } from './phone';

export interface Session {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const ARGON = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;
const INVALID = () => new DomainError(401, 'UNAUTHENTICATED', 'Identifiant ou mot de passe incorrect');

/** Inscription, connexion, jetons (SEC-2, SEC-3, SEC-6, SEC-11). */
@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService, private readonly clock: Clock, private readonly audit: AuditService) {}

  async register(input: RegisterInput): Promise<Session> {
    const country = await this.prisma.countryProfile.findUnique({ where: { countryCode: input.countryCode } });
    if (!country) throw new DomainError(422, 'VALIDATION_FAILED', 'Pays non pris en charge');
    const login = await this.loginFields(input.identifier, [country.countryCode]);
    const passwordHash = await argon2.hash(input.password, ARGON);
    const lang = country.defaultLanguage;
    return this.prisma.tx(async (db) => {
      await this.assertFree(db, login);
      const user = await db.user.create({ data: { fullName: input.fullName, ...login, passwordHash } });
      const audit = { createdBy: user.id, updatedBy: user.id };
      const farm = await db.farm.create({
        data: {
          name: input.farmName, countryCode: country.countryCode, currencyCode: country.defaultCurrency, locale: country.defaultLocale,
          timezone: country.defaultTimezone, defaultLanguage: lang, ...audit,
          settings: { ...STARTER_EGG_SETTINGS, ...STARTER_FARM_SETTINGS, traySize: country.traySize },
        },
      });
      const scoped = { farmId: farm.id, ...audit };
      await db.membership.create({ data: { ...scoped, userId: user.id, role: 'ADMIN', lastSeenAt: this.clock.now() } });
      const methods = country.paymentMethods as Array<{ code: string; label: string; requiresReference: boolean }>;
      await db.paymentMethod.createMany({ data: methods.map((m, i) => ({ ...scoped, code: m.code, label: m.label, requiresReference: m.requiresReference, sort: i })) });
      await db.customerChannel.createMany({ data: (STARTER_CHANNELS[lang] ?? STARTER_CHANNELS['fr']!).map(([code, label]) => ({ ...scoped, code, label })) });
      await db.ageBracket.createMany({ data: (STARTER_AGE_BRACKETS[lang] ?? STARTER_AGE_BRACKETS['fr']!).map(([code, label, minDays, maxDays], i) => ({ ...scoped, code, label, minDays, maxDays, sort: i })) });
      await this.audit.log(db, { entityType: 'Farm', entityId: farm.id, summary: 'a créé l’élevage', route: '/parametres/elevage' }, user.id, farm.id);
      return this.openSession(db, user.id, farm.id);
    });
  }

  async login(input: LoginInput): Promise<Session> {
    const countries = (await this.prisma.countryProfile.findMany({ select: { countryCode: true } })).map((c) => c.countryCode);
    const ids = isEmail(input.identifier)
      ? [{ email: input.identifier.toLowerCase() }]
      : countries.map((c) => toE164(input.identifier, c)).filter((p): p is string => !!p).map((phone) => ({ phone }));
    const user = ids.length ? await this.prisma.user.findFirst({ where: { OR: ids } }) : null;
    const now = this.clock.now();
    if (!user) {
      // Même coût qu'un vrai contrôle : pas d'énumération par le temps de réponse (SEC-4).
      await argon2.hash(input.password, ARGON);
      throw INVALID();
    }
    if (user.lockedUntil && user.lockedUntil > now) {
      throw new DomainError(429, 'RATE_LIMITED', 'Trop d’essais : réessayez dans quelques minutes');
    }
    if (!(await argon2.verify(user.passwordHash, input.password))) {
      const failures = user.failedLogins + 1;
      const lockMinutes = failures >= 5 ? Math.min(30, 2 ** (failures - 5)) : 0;
      await this.prisma.user.update({ where: { id: user.id }, data: { failedLogins: failures, lockedUntil: lockMinutes ? new Date(now.getTime() + lockMinutes * 60_000) : null } });
      throw INVALID();
    }
    const membership = await this.prisma.membership.findFirst({ where: { userId: user.id, status: 'ACTIVE' }, orderBy: { lastSeenAt: { sort: 'desc', nulls: 'last' } } });
    if (!membership) throw INVALID();
    return this.prisma.tx(async (db) => {
      await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: now } });
      await db.membership.update({ where: { id: membership.id }, data: { lastSeenAt: now } });
      return this.openSession(db, user.id, membership.farmId);
    });
  }

  /** Rotation : chaque refresh remplace le jeton ; réutiliser un ancien jeton révoque toute la famille (SEC-11). */
  async refresh(token: string | undefined): Promise<Session> {
    if (!token) throw new DomainError(401, 'UNAUTHENTICATED', 'Session expirée');
    const now = this.clock.now();
    return this.prisma.tx(async (db) => {
      const row = await db.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
      if (!row) throw new DomainError(401, 'UNAUTHENTICATED', 'Session expirée');
      if (row.revokedAt) {
        await db.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: now } });
        throw new DomainError(401, 'UNAUTHENTICATED', 'Session expirée');
      }
      if (row.expiresAt < now) throw new DomainError(401, 'UNAUTHENTICATED', 'Session expirée');
      const membership = await db.membership.findFirst({ where: { userId: row.userId, status: 'ACTIVE' }, orderBy: { lastSeenAt: { sort: 'desc', nulls: 'last' } } });
      if (!membership) throw new DomainError(401, 'UNAUTHENTICATED', 'Accès retiré');
      const next = await this.openSession(db, row.userId, membership.farmId, row.familyId);
      await db.refreshToken.update({ where: { id: row.id }, data: { revokedAt: now, replacedBy: next.refreshId } });
      await db.membership.update({ where: { id: membership.id }, data: { lastSeenAt: now } });
      return next;
    });
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (row) await this.prisma.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: this.clock.now() } });
  }

  /** Réponse identique que le compte existe ou non (SEC-4). L'envoi du lien passera par le module e-mail. */
  async forgotPassword(identifier: string): Promise<{ sent: true }> {
    const user = isEmail(identifier) ? await this.prisma.user.findUnique({ where: { email: identifier.toLowerCase() } }) : null;
    if (user) {
      const token = randomBytes(32).toString('base64url');
      await this.prisma.passwordReset.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(this.clock.now().getTime() + 3_600_000) } });
    }
    return { sent: true };
  }

  async invitationInfo(token: string): Promise<{ farmName: string; role: string; invitedBy: string }> {
    const inv = await this.validInvitation(this.prisma, token);
    const [farm, by] = await Promise.all([
      this.prisma.farm.findUniqueOrThrow({ where: { id: inv.farmId }, select: { name: true } }),
      inv.createdBy ? this.prisma.user.findUnique({ where: { id: inv.createdBy }, select: { fullName: true } }) : null,
    ]);
    return { farmName: farm.name, role: inv.role, invitedBy: by?.fullName.split(' ')[0] ?? '—' };
  }

  async acceptInvitation(input: AcceptInvitationInput): Promise<Session> {
    const passwordHash = await argon2.hash(input.password, ARGON);
    return this.prisma.tx(async (db) => {
      const inv = await this.validInvitation(db, input.token);
      const farm = await db.farm.findUniqueOrThrow({ where: { id: inv.farmId }, select: { countryCode: true } });
      const login = await this.loginFields(input.identifier, [farm.countryCode]);
      await this.assertFree(db, login);
      const user = await db.user.create({ data: { fullName: input.fullName, ...login, passwordHash } });
      // Usage unique garanti par une écriture conditionnelle : deux acceptations simultanées ne passent pas.
      const used = await db.invitation.updateMany({ where: { id: inv.id, usedAt: null }, data: { usedAt: this.clock.now(), usedBy: user.id } });
      if (used.count !== 1) throw new DomainError(410, 'INVITATION_INVALID', 'Lien expiré ou déjà utilisé');
      await db.membership.create({ data: { farmId: inv.farmId, userId: user.id, role: inv.role, createdBy: user.id, updatedBy: user.id, lastSeenAt: this.clock.now() } });
      await this.audit.log(db, { entityType: 'Membership', entityId: user.id, summary: 'a rejoint l’élevage', route: '/parametres/membres' }, user.id, inv.farmId);
      return this.openSession(db, user.id, inv.farmId);
    });
  }

  private async validInvitation(db: Db, token: string) {
    const inv = await db.invitation.findUnique({ where: { tokenHash: sha256(token) } });
    if (!inv || inv.usedAt || inv.expiresAt < this.clock.now()) throw new DomainError(410, 'INVITATION_INVALID', 'Lien expiré ou déjà utilisé');
    return inv;
  }

  private async loginFields(identifier: string, countries: string[]): Promise<{ email: string | null; phone: string | null }> {
    if (isEmail(identifier)) return { email: identifier.trim().toLowerCase(), phone: null };
    const phone = countries.map((c) => toE164(identifier, c)).find(Boolean);
    if (!phone) throw new DomainError(422, 'VALIDATION_FAILED', 'Numéro de téléphone invalide', [{ path: 'identifier', message: 'Numéro invalide' }]);
    return { email: null, phone };
  }

  private async assertFree(db: Db, login: { email: string | null; phone: string | null }): Promise<void> {
    const taken = await db.user.findFirst({ where: login.email ? { email: login.email } : { phone: login.phone } });
    if (taken) throw new DomainError(409, 'VALIDATION_FAILED', 'Un compte existe déjà avec cet identifiant', [{ path: 'identifier', message: 'Déjà utilisé' }]);
  }

  private async openSession(db: Db, userId: string, farmId: string, familyId: string = randomUUID()): Promise<Session & { refreshId: string }> {
    const cfg = loadConfig();
    const refreshToken = randomBytes(32).toString('base64url');
    const refreshExpiresAt = new Date(this.clock.now().getTime() + cfg.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
    const row = await db.refreshToken.create({ data: { userId, familyId, tokenHash: sha256(refreshToken), expiresAt: refreshExpiresAt } });
    const accessToken = await this.jwt.signAsync({ sub: userId, farm: farmId });
    return { accessToken, refreshToken, refreshExpiresAt, refreshId: row.id };
  }
}

export { sha256 };
