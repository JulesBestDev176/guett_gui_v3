import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AcceptInvitationInput, ForgotPasswordResponse, LoginInput, PhoneResetInput, RegisterInput, ResetPasswordInput, ResetPasswordResponse } from '@guettgui/contracts';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { loadConfig } from '../../../config';
import { AuditService } from '../../../core/audit.service';
import { Clock } from '../../../core/clock';
import { DomainError } from '../../../core/errors';
import { type Db, PrismaService } from '../../../core/prisma.service';
import type { User } from '../../../generated/prisma/client';
import { FarmFactory } from './farm-factory';
import { PhoneCodeService } from './phone-code.service';
import { isEmail, toE164 } from './phone';
import { SubscriptionFacade } from '../../subscription/facade';
import { EmailOutboxService } from '../../email/application/email-outbox.service';

export interface Session {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const isResetPasswordResponse = (value: unknown): value is ResetPasswordResponse =>
  typeof value === 'object' && value !== null && 'reset' in value && value.reset === true;
/** Deux demandes parties en même temps avec le même jeton : au-delà de ce délai, un jeton déjà remplacé a été volé. */
const ROTATION_GRACE_MS = 10_000;
const ARGON = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;
const INVALID = () => new DomainError(401, 'UNAUTHENTICATED', 'Identifiant ou mot de passe incorrect');

/** Inscription, connexion, jetons (SEC-2, SEC-3, SEC-6, SEC-11). */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly clock: Clock,
    private readonly audit: AuditService,
    private readonly emailOutbox: EmailOutboxService,
    private readonly subscriptions: SubscriptionFacade,
    private readonly farms: FarmFactory,
    private readonly codes: PhoneCodeService,
  ) {}

  async register(input: RegisterInput): Promise<Session> {
    const country = await this.prisma.countryProfile.findUnique({ where: { countryCode: input.countryCode } });
    if (!country) throw new DomainError(422, 'VALIDATION_FAILED', 'Pays non pris en charge');
    const login = await this.loginFields(input.identifier, [country.countryCode]);
    const passwordHash = await argon2.hash(input.password, ARGON);
    return this.prisma.tx(async (db) => {
      await this.assertFree(db, login);
      const user = await db.user.create({ data: { fullName: input.fullName, ...login, passwordHash } });
      const farm = await this.farms.create(db, { userId: user.id, name: input.farmName, country });
      await this.subscriptions.startTrial(db, { id: farm.id, timezone: farm.timezone }, user.id);
      return this.openSession(db, user.id, farm.id);
    });
  }

  /** Mot de passe oublié avec un téléphone : le code remplace le lien envoyé par e-mail ; les autres sessions sont fermées. */
  async resetByPhone(input: PhoneResetInput): Promise<Session> {
    const phone = toE164(input.phone, loadConfig().MARKET_COUNTRY) ?? '';
    const consume = await this.codes.check(phone, 'RESET', input.code);
    const passwordHash = await argon2.hash(input.password, ARGON);
    return this.prisma.tx(async (db) => {
      await consume(db);
      const user = await db.user.update({ where: { phone }, data: { passwordHash, failedLogins: 0, lockedUntil: null } });
      await db.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: this.clock.now() } });
      return this.openSession(db, user.id, (await this.currentMembership(db, user.id))?.farmId ?? null);
    });
  }

  /** Connexion à l'application de gestion : un élevage est nécessaire. */
  async login(input: LoginInput): Promise<Session> {
    const user = await this.authenticate(input);
    const membership = await this.currentMembership(this.prisma, user.id);
    if (!membership) throw INVALID();
    return this.prisma.tx(async (db) => {
      await this.signedIn(db, user.id, membership.id);
      // Élevage né de l'ancienne boutique (ADR 0015) : la première connexion à l'application ouvre l'élevage complet, et son essai.
      const opened = await db.farm.updateMany({ where: { id: membership.farmId, marketOnly: true }, data: { marketOnly: false } });
      if (opened.count) {
        const farm = await db.farm.findUniqueOrThrow({ where: { id: membership.farmId }, select: { id: true, timezone: true } });
        await this.subscriptions.startTrial(db, farm, user.id);
      }
      return this.openSession(db, user.id, membership.farmId);
    });
  }

  /** Connexion au site d'annonces, pour son administration : un compte sans élevage convient. */
  async marketLogin(input: LoginInput): Promise<Session> {
    const user = await this.authenticate(input);
    return this.prisma.tx(async (db) => {
      const membership = await this.currentMembership(db, user.id);
      await this.signedIn(db, user.id, membership?.id ?? null);
      return this.openSession(db, user.id, membership?.farmId ?? null);
    });
  }

  private currentMembership(db: Db | PrismaService, userId: string) {
    return db.membership.findFirst({ where: { userId, status: 'ACTIVE' }, orderBy: { lastSeenAt: { sort: 'desc', nulls: 'last' } }, include: { farm: { select: { marketOnly: true } } } });
  }

  private async signedIn(db: Db, userId: string, membershipId: string | null): Promise<void> {
    const now = this.clock.now();
    await db.user.update({ where: { id: userId }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: now } });
    if (membershipId) await db.membership.update({ where: { id: membershipId }, data: { lastSeenAt: now } });
  }

  private async authenticate(input: LoginInput): Promise<User> {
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
      // Compté par la base : des essais lancés en même temps comptent tous (SEC-6).
      const { failedLogins } = await this.prisma.user.update({ where: { id: user.id }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true } });
      if (failedLogins >= 5) {
        const lockMinutes = Math.min(30, 2 ** (failedLogins - 5));
        await this.prisma.user.update({ where: { id: user.id }, data: { lockedUntil: new Date(now.getTime() + lockMinutes * 60_000) } });
      }
      throw INVALID();
    }
    return user;
  }

  /** Rotation : chaque refresh remplace le jeton ; réutiliser un ancien jeton révoque toute la famille (SEC-11). */
  async refresh(token: string | undefined, market = false): Promise<Session> {
    if (!token) throw new DomainError(401, 'UNAUTHENTICATED', 'Session expirée');
    const now = this.clock.now();
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (!row || row.expiresAt < now) throw new DomainError(401, 'UNAUTHENTICATED', 'Session expirée');
    if (row.revokedAt) {
      // Hors de toute transaction : l'erreur qui suit annulerait la révocation. Deux onglets qui se croisent ne sont pas un vol.
      if (now.getTime() - row.revokedAt.getTime() > ROTATION_GRACE_MS) {
        await this.prisma.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: now } });
      }
      throw new DomainError(401, 'UNAUTHENTICATED', 'Session expirée');
    }
    return this.prisma.tx(async (db) => {
      const membership = await this.currentMembership(db, row.userId);
      // Le site d'annonces accepte un compte sans élevage ; l'application attend une connexion pour ouvrir un élevage né de l'ancienne boutique.
      if (!market && (!membership || membership.farm.marketOnly)) throw new DomainError(401, 'UNAUTHENTICATED', 'Accès retiré');
      const next = await this.openSession(db, row.userId, membership?.farmId ?? null, row.familyId);
      const replaced = await db.refreshToken.updateMany({ where: { id: row.id, revokedAt: null }, data: { revokedAt: now, replacedBy: next.refreshId } });
      if (replaced.count !== 1) throw new DomainError(401, 'UNAUTHENTICATED', 'Session expirée');
      if (membership) await db.membership.update({ where: { id: membership.id }, data: { lastSeenAt: now } });
      return next;
    });
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (row) await this.prisma.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: this.clock.now() } });
  }

  /** Met en file la même demande générique pour toute adresse afin d’éviter l’énumération (SEC-4). */
  async requestPasswordReset(email: string): Promise<ForgotPasswordResponse> {
    await this.prisma.tx((db) => this.emailOutbox.enqueue(db, {
      kind: 'PASSWORD_RESET_REQUEST',
      email,
    }));
    return { sent: true };
  }

  async resetPassword(input: ResetPasswordInput, idempotencyKey: string): Promise<ResetPasswordResponse> {
    const passwordHash = await argon2.hash(input.password, ARGON);
    const now = this.clock.now();
    const tokenHash = sha256(input.token);
    // Le mot de passe n'entre pas dans l'empreinte gardée, même haché vite : un rejeu le compare à celui du compte.
    const requestHash = sha256(`reset-password ${tokenHash}`);
    return this.prisma.tx(async (db) => {
      const reset = await db.passwordReset.findUnique({ where: { tokenHash } });
      if (!reset) {
        throw new DomainError(410, 'PASSWORD_RESET_INVALID', 'Le lien a expiré ou a déjà été utilisé');
      }

      const replay = async (): Promise<ResetPasswordResponse | null> => {
        const previous = await db.idempotencyKey.findUnique({
          where: { userId_key: { userId: reset.userId, key: idempotencyKey } },
        });
        if (!previous) return null;
        const { passwordHash: current } = await db.user.findUniqueOrThrow({ where: { id: reset.userId }, select: { passwordHash: true } });
        if (previous.requestHash !== requestHash || !isResetPasswordResponse(previous.response) || !(await argon2.verify(current, input.password))) {
          throw new DomainError(409, 'IDEMPOTENCY_CONFLICT', 'Cette clé a déjà servi pour une autre requête');
        }
        return previous.response;
      };

      const previousResponse = await replay();
      if (previousResponse) return previousResponse;

      if (reset.usedAt || reset.expiresAt <= now) {
        throw new DomainError(410, 'PASSWORD_RESET_INVALID', 'Le lien a expiré ou a déjà été utilisé');
      }

      const consumed = await db.passwordReset.updateMany({
        where: { id: reset.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) {
        const concurrentResponse = await replay();
        if (concurrentResponse) return concurrentResponse;
        throw new DomainError(410, 'PASSWORD_RESET_INVALID', 'Le lien a expiré ou a déjà été utilisé');
      }

      await db.passwordReset.updateMany({
        where: { userId: reset.userId, usedAt: null },
        data: { usedAt: now },
      });
      await db.user.update({
        where: { id: reset.userId },
        data: { passwordHash, failedLogins: 0, lockedUntil: null },
      });
      await db.refreshToken.updateMany({
        where: { userId: reset.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await db.idempotencyKey.create({
        data: {
          userId: reset.userId,
          key: idempotencyKey,
          requestHash,
          statusCode: 200,
          response: { reset: true },
        },
      });
      return { reset: true };
    });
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
      await this.subscriptions.takeSeat(db, inv.farmId, () => db.membership.count({ where: { farmId: inv.farmId, status: 'ACTIVE' } }));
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

  private async openSession(db: Db, userId: string, farmId: string | null, familyId: string = randomUUID()): Promise<Session & { refreshId: string }> {
    const cfg = loadConfig();
    const refreshToken = randomBytes(32).toString('base64url');
    const refreshExpiresAt = new Date(this.clock.now().getTime() + cfg.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
    const row = await db.refreshToken.create({ data: { userId, familyId, tokenHash: sha256(refreshToken), expiresAt: refreshExpiresAt } });
    const accessToken = await this.jwt.signAsync(farmId ? { sub: userId, farm: farmId } : { sub: userId });
    return { accessToken, refreshToken, refreshExpiresAt, refreshId: row.id };
  }
}

export { sha256 };
