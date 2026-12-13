export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailProvider {
  send(message: EmailMessage, idempotencyKey: string): Promise<{ providerId: string }>;
}

export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');

export class EmailProviderError extends Error {
  readonly code = 'EMAIL_PROVIDER_FAILURE';

  constructor() {
    super('Email provider request failed');
    this.name = 'EmailProviderError';
  }
}
