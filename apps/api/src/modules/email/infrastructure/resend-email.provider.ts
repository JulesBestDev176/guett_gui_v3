import { Resend } from 'resend';
import type { EmailMessage, EmailProvider } from '../domain/email-provider';
import { EmailProviderError } from '../domain/email-provider';

export class ResendEmailProvider implements EmailProvider {
  constructor(
    private readonly client: Resend,
    private readonly from: string,
  ) {}

  async send(message: EmailMessage, idempotencyKey: string): Promise<{ providerId: string }> {
    let response: Awaited<ReturnType<Resend['emails']['send']>>;
    try {
      response = await this.client.emails.send({
        from: this.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      }, { idempotencyKey });
    } catch {
      throw new EmailProviderError();
    }

    if (response.error || !response.data?.id) {
      throw new EmailProviderError();
    }

    return { providerId: response.data.id };
  }
}
