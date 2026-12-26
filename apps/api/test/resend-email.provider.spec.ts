import { Resend } from 'resend';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResendEmailProvider } from '../src/modules/email/infrastructure/resend-email.provider';

describe('ResendEmailProvider', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sends the complete message with a stable idempotency key and returns the provider id', async () => {
    const client = new Resend('re_test');
    const send = vi.spyOn(client.emails, 'send').mockResolvedValue({
      data: { id: 'email-123' },
      error: null,
      headers: null,
    });
    const provider = new ResendEmailProvider(client, 'Ngunu gui <hello@example.com>');

    await expect(provider.send({
      to: 'awa@example.com',
      subject: 'Invitation',
      text: 'Texte',
      html: '<p>Texte</p>',
    }, 'outbox-uuid')).resolves.toEqual({ providerId: 'email-123' });

    expect(send).toHaveBeenCalledWith({
      from: 'Ngunu gui <hello@example.com>',
      to: 'awa@example.com',
      subject: 'Invitation',
      text: 'Texte',
      html: '<p>Texte</p>',
    }, { idempotencyKey: 'outbox-uuid' });
  });

  it('does not expose provider response details when Resend rejects a message', async () => {
    const client = new Resend('re_test');
    vi.spyOn(client.emails, 'send').mockResolvedValue({
      data: null,
      error: { name: 'application_error', message: 'private awa@example.com token-secret', statusCode: 500 },
      headers: null,
    });
    const provider = new ResendEmailProvider(client, 'hello@example.com');

    await expect(provider.send({
      to: 'awa@example.com',
      subject: 'Invitation',
      text: 'Texte',
      html: '<p>Texte</p>',
    }, 'outbox-uuid')).rejects.toThrow('Email provider request failed');
  });

  it('treats a successful response without an id as a sanitized failure', async () => {
    const client = new Resend('re_test');
    vi.spyOn(client.emails, 'send').mockResolvedValue({
      data: { id: '' },
      error: null,
      headers: null,
    });
    const provider = new ResendEmailProvider(client, 'hello@example.com');

    await expect(provider.send({
      to: 'awa@example.com',
      subject: 'Invitation',
      text: 'Texte',
      html: '<p>Texte</p>',
    }, 'outbox-uuid')).rejects.toThrow('Email provider request failed');
  });

  it('sanitizes thrown SDK errors before they reach the worker', async () => {
    const client = new Resend('re_test');
    vi.spyOn(client.emails, 'send').mockRejectedValue(new Error('private awa@example.com token-secret'));
    const provider = new ResendEmailProvider(client, 'hello@example.com');

    await expect(provider.send({
      to: 'awa@example.com',
      subject: 'Invitation',
      text: 'Texte',
      html: '<p>Texte</p>',
    }, 'outbox-uuid')).rejects.toThrow('Email provider request failed');
  });
});
