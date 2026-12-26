import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig, resetConfigForTests } from '../src/config';

const encryptionKey = Buffer.alloc(32, 7).toString('base64');

function validEnv(): NodeJS.ProcessEnv {
  return {
    DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
    JWT_SECRET: 'test-secret-with-more-than-thirty-two-bytes',
    RESEND_API_KEY: 're_test_placeholder',
    EMAIL_FROM: 'notifications@example.com',
    EMAIL_OUTBOX_ENCRYPTION_KEY: encryptionKey,
  };
}

describe('email configuration', () => {
  afterEach(() => resetConfigForTests());

  it('decodes the canonical 32-byte encryption key', () => {
    const config = loadConfig(validEnv());

    expect(config).toMatchObject({
      RESEND_API_KEY: 're_test_placeholder',
      EMAIL_FROM: 'notifications@example.com',
      EMAIL_OUTBOX_ENCRYPTION_KEY: Buffer.alloc(32, 7),
    });
  });

  it.each(['RESEND_API_KEY', 'EMAIL_FROM', 'EMAIL_OUTBOX_ENCRYPTION_KEY'])(
    'requires %s',
    (name) => {
      const env = validEnv();
      delete env[name];

      expect(() => loadConfig(env)).toThrow(name);
    },
  );

  it.each(['not-base64', Buffer.alloc(31, 7).toString('base64')])(
    'rejects an invalid encryption key: %s',
    (value) => {
      expect(() =>
        loadConfig({ ...validEnv(), EMAIL_OUTBOX_ENCRYPTION_KEY: value }),
      ).toThrow('EMAIL_OUTBOX_ENCRYPTION_KEY');
    },
  );

  it('treats a blank VOICE_URL as no voice service and refuses an invalid one', () => {
    expect(loadConfig({ ...validEnv(), VOICE_URL: '' }).VOICE_URL).toBeUndefined();
    resetConfigForTests();
    expect(() => loadConfig({ ...validEnv(), VOICE_URL: 'voice' })).toThrow('VOICE_URL');
  });

  it('keeps the assistant off unless ASSISTANT_ENABLED is true', () => {
    expect(loadConfig(validEnv()).ASSISTANT_ENABLED).toBe(false);
    resetConfigForTests();
    expect(loadConfig({ ...validEnv(), ASSISTANT_ENABLED: 'true' }).ASSISTANT_ENABLED).toBe(true);
  });
});
