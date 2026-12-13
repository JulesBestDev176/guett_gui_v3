import { Clock } from '../../../core/clock';
import type { Db } from '../../../core/prisma.service';
import type { EmailOutbox } from '../../../generated/prisma/client';
import { decryptEmailPayload, encryptEmailPayload } from '../infrastructure/email-payload-crypto';

export type EnqueueEmailInput =
  | {
      kind: 'INVITATION';
      invitationId: string;
      to: string;
      farmName: string;
      roleLabel: string;
      link: string;
    }
  | { kind: 'PASSWORD_RESET_REQUEST'; email: string };

export class EmailOutboxService {
  constructor(
    private readonly encryptionKey: Buffer,
    private readonly clock: Clock,
  ) {}

  async enqueue(db: Db, input: EnqueueEmailInput): Promise<string> {
    const { kind, invitationId, payload } = input.kind === 'INVITATION'
      ? {
          kind: input.kind,
          invitationId: input.invitationId,
          payload: {
            to: input.to.trim().toLowerCase(),
            farmName: input.farmName,
            roleLabel: input.roleLabel,
            link: input.link,
          },
        }
      : {
          kind: input.kind,
          invitationId: undefined,
          payload: { email: input.email.trim().toLowerCase() },
        };
    const encrypted = this.encryptPayload(payload);
    const row = await db.emailOutbox.create({
      data: {
        kind,
        invitationId,
        ...encrypted,
        nextAttemptAt: this.clock.now(),
      },
      select: { id: true },
    });
    return row.id;
  }

  encryptPayload<T>(payload: T): { encryptedPayload: string; payloadIv: string; payloadAuthTag: string } {
    const encrypted = encryptEmailPayload(payload, this.encryptionKey);
    return {
      encryptedPayload: encrypted.ciphertext,
      payloadIv: encrypted.iv,
      payloadAuthTag: encrypted.authTag,
    };
  }

  decryptPayload<T>(row: Pick<EmailOutbox, 'encryptedPayload' | 'payloadIv' | 'payloadAuthTag'>): T {
    if (!row.encryptedPayload || !row.payloadIv || !row.payloadAuthTag) {
      throw new TypeError('Email outbox payload is unavailable');
    }
    return decryptEmailPayload<T>({
      ciphertext: row.encryptedPayload,
      iv: row.payloadIv,
      authTag: row.payloadAuthTag,
    }, this.encryptionKey);
  }
}
