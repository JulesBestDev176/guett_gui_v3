import type { EmailMessage, EmailProvider } from '../../src/modules/email/domain/email-provider';

export class FakeEmailProvider implements EmailProvider {
  readonly messages: EmailMessage[] = [];
  readonly idempotencyKeys: string[] = [];
  failWith: Error | undefined;

  async send(message: EmailMessage, idempotencyKey: string): Promise<{ providerId: string }> {
    this.messages.push(message);
    this.idempotencyKeys.push(idempotencyKey);
    if (this.failWith) throw this.failWith;
    return { providerId: `fake-${this.messages.length}` };
  }
}
