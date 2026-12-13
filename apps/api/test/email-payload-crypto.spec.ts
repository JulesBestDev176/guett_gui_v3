import { describe, expect, it } from 'vitest';
import {
  decryptEmailPayload,
  encryptEmailPayload,
} from '../src/modules/email/infrastructure/email-payload-crypto';

describe('email payload encryption', () => {
  const key = Buffer.alloc(32, 7);

  it('round-trips JSON through AES-256-GCM', () => {
    const value = { to: 'awa@example.test', token: 'one-time-token' };

    expect(decryptEmailPayload(encryptEmailPayload(value, key), key)).toEqual(value);
  });

  it('rejects a payload authenticated with another key', () => {
    const payload = encryptEmailPayload({ token: 'secret' }, key);

    expect(() => decryptEmailPayload(payload, Buffer.alloc(32, 8))).toThrow();
  });

  it('rejects a key that is not 32 bytes', () => {
    expect(() => encryptEmailPayload({ token: 'secret' }, Buffer.alloc(31))).toThrow(
      '32 bytes',
    );
  });

  it('rejects a payload whose ciphertext has been changed', () => {
    const payload = encryptEmailPayload({ token: 'secret' }, key);
    const ciphertext = Buffer.from(payload.ciphertext, 'base64');
    ciphertext[0] = ciphertext[0]! ^ 1;
    payload.ciphertext = ciphertext.toString('base64');

    expect(() => decryptEmailPayload(payload, key)).toThrow();
  });
});
