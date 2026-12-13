import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { loadConfig } from '../../../config';
import { Clock } from '../../../core/clock';
import { type Db, PrismaService } from '../../../core/prisma.service';
import { Prisma } from '../../../generated/prisma/client';
import { EMAIL_PROVIDER, EmailProviderError, type EmailMessage, type EmailProvider } from '../domain/email-provider';
import { EmailOutboxService } from './email-outbox.service';
import { renderInvitationEmail, renderPasswordResetEmail } from './email-templates';

const BATCH_SIZE = 50;
const LOCK_DURATION_MS = 60_000;
const MAX_ATTEMPTS = 5;
const BASE_RETRY_DELAY_MS = 30_000;
const MAX_RETRY_DELAY_MS = 15 * 60_000;
const PASSWORD_RESET_TTL_MS = 30 * 60_000;
const POLL_INTERVAL_MS = 5_000;

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

type InvitationPayload = { to: string; farmName: string; roleLabel: string; link: string };
type PasswordResetRequestPayload = { email: string };
type PasswordResetPayload = { to: string; link: string };

@Injectable()
export class EmailOutboxWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EmailOutboxWorker.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: EmailOutboxService,
    @Inject(EMAIL_PROVIDER) private readonly provider: EmailProvider,
    private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    if (loadConfig().NODE_ENV === 'test') return;
    this.timer = setInterval(() => {
      void this.runOnce().catch(() => this.logger.error('Email outbox worker failed'));
    }, POLL_INTERVAL_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async runOnce(): Promise<number> {
    const now = this.clock.now();
    const candidates = await this.prisma.emailOutbox.findMany({
      where: {
        OR: [
          { status: 'PENDING', nextAttemptAt: { lte: now } },
          { status: 'PROCESSING', lockedUntil: { lte: now } },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: BATCH_SIZE,
    });

    for (const candidate of candidates) {
      if (candidate.status !== 'PENDING' && candidate.status !== 'PROCESSING') continue;
      const row = await this.claim(candidate.id, candidate.status, candidate.attempts, now);
      if (row) await this.process(row);
    }
    return candidates.length;
  }

  private async claim(id: string, status: 'PENDING' | 'PROCESSING', attempts: number, now: Date) {
    const where = status === 'PENDING'
      ? { id, status: 'PENDING' as const, nextAttemptAt: { lte: now } }
      : { id, status: 'PROCESSING' as const, lockedUntil: { lte: now } };

    if (attempts >= MAX_ATTEMPTS) {
      const row = await this.prisma.emailOutbox.findUniqueOrThrow({ where: { id } });
      await this.prisma.emailOutbox.updateMany({
        where,
        data: {
          status: 'FAILED',
          lockedUntil: null,
          lastError: 'EMAIL_PROVIDER_FAILURE',
          ...(row.kind === 'INVITATION' ? {} : this.clearPayload()),
        },
      });
      return null;
    }

    const claimed = await this.prisma.emailOutbox.updateMany({
      where,
      data: {
        status: 'PROCESSING',
        attempts: { increment: 1 },
        lockedUntil: new Date(now.getTime() + LOCK_DURATION_MS),
      },
    });
    if (claimed.count !== 1) return null;
    return this.prisma.emailOutbox.findUniqueOrThrow({ where: { id } });
  }

  private async process(row: Awaited<ReturnType<PrismaService['emailOutbox']['findUniqueOrThrow']>>): Promise<void> {
    if (row.kind === 'PASSWORD_RESET_REQUEST') {
      const payload = await this.readPayload<PasswordResetRequestPayload>(row);
      if (!payload) return;
      await this.convertPasswordResetRequest(row, payload);
      return;
    }

    let message: EmailMessage;
    if (row.kind === 'INVITATION') {
      const payload = await this.readPayload<InvitationPayload>(row);
      if (!payload) return;
      message = { ...renderInvitationEmail(payload), to: payload.to };
    } else {
      const payload = await this.readPayload<PasswordResetPayload>(row);
      if (!payload) return;
      message = { ...renderPasswordResetEmail(payload), to: payload.to };
    }

    try {
      await this.provider.send(message, row.id);
    } catch (error) {
      await this.handleDeliveryFailure(row, error);
      return;
    }

    await this.updateClaim(row, {
      status: 'SENT',
      sentAt: this.clock.now(),
      lockedUntil: null,
      lastError: null,
      ...this.clearPayload(),
    });
  }

  private async readPayload<T>(
    row: Awaited<ReturnType<PrismaService['emailOutbox']['findUniqueOrThrow']>>,
  ): Promise<T | null> {
    try {
      return this.outbox.decryptPayload<T>(row);
    } catch {
      await this.updateClaim(row, {
        status: 'FAILED',
        lockedUntil: null,
        lastError: 'EMAIL_PAYLOAD_INVALID',
        ...this.clearPayload(),
      });
      this.logger.warn('Discarded an invalid email outbox payload');
      return null;
    }
  }

  private async convertPasswordResetRequest(
    row: Awaited<ReturnType<PrismaService['emailOutbox']['findUniqueOrThrow']>>,
    payload: PasswordResetRequestPayload,
  ): Promise<void> {
    const email = payload.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!user) {
      await this.updateClaim(row, {
        status: 'COMPLETED',
        lockedUntil: null,
        ...this.clearPayload(),
      });
      return;
    }

    const token = randomBytes(32).toString('base64url');
    const now = this.clock.now();
    const link = new URL('/reinitialiser-mot-de-passe', loadConfig().PUBLIC_APP_URL);
    link.searchParams.set('token', token);
    const encrypted = this.outbox.encryptPayload({ to: email, link: link.toString() });

    await this.prisma.tx(async (db) => {
      await db.passwordReset.create({
        data: {
          userId: user.id,
          tokenHash: sha256(token),
          expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
        },
      });
      await this.updateClaimInTransaction(db, row, {
        kind: 'PASSWORD_RESET',
        status: 'PENDING',
        attempts: 0,
        nextAttemptAt: now,
        lockedUntil: null,
        sentAt: null,
        lastError: null,
        ...encrypted,
      });
    });
  }

  private async handleDeliveryFailure(
    row: Awaited<ReturnType<PrismaService['emailOutbox']['findUniqueOrThrow']>>,
    error: unknown,
  ): Promise<void> {
    const now = this.clock.now();
    const code = error instanceof EmailProviderError ? error.code : 'EMAIL_PROVIDER_FAILURE';
    const exhausted = row.attempts >= MAX_ATTEMPTS;
    const delay = Math.min(BASE_RETRY_DELAY_MS * 2 ** (row.attempts - 1), MAX_RETRY_DELAY_MS);
    await this.updateClaim(row, {
      status: exhausted ? 'FAILED' : 'PENDING',
      lockedUntil: null,
      lastError: code,
      ...(exhausted
        ? row.kind === 'INVITATION' ? {} : this.clearPayload()
        : { nextAttemptAt: new Date(now.getTime() + delay) }),
    });
    this.logger.warn(`Email delivery failed (${code})`);
  }

  private updateClaim(
    row: Awaited<ReturnType<PrismaService['emailOutbox']['findUniqueOrThrow']>>,
    data: Prisma.EmailOutboxUpdateManyMutationInput,
  ): Promise<void> {
    return this.updateClaimInTransaction(this.prisma, row, data);
  }

  private async updateClaimInTransaction(
    db: Db | PrismaService,
    row: Awaited<ReturnType<PrismaService['emailOutbox']['findUniqueOrThrow']>>,
    data: Prisma.EmailOutboxUpdateManyMutationInput,
  ): Promise<void> {
    const updated = await db.emailOutbox.updateMany({
      where: { id: row.id, status: 'PROCESSING', lockedUntil: row.lockedUntil },
      data,
    });
    if (updated.count !== 1) throw new Error('Email outbox claim was lost');
  }

  private clearPayload() {
    return { encryptedPayload: null, payloadIv: null, payloadAuthTag: null };
  }
}
