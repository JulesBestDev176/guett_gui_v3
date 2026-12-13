import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

export interface EncryptedEmailPayload {
  iv: string;
  ciphertext: string;
  authTag: string;
}

function assertKey(key: Buffer): void {
  if (key.length !== 32) {
    throw new TypeError('Email payload encryption key must be 32 bytes');
  }
}

function decodeBase64(value: string, field: string): Buffer {
  const decoded = Buffer.from(value, 'base64');
  if (decoded.toString('base64') !== value) {
    throw new TypeError(`Encrypted email payload ${field} must be canonical base64`);
  }
  return decoded;
}

export function encryptEmailPayload<T>(value: T, key: Buffer): EncryptedEmailPayload {
  assertKey(key);
  const serialized = JSON.stringify(value);
  if (serialized === undefined) {
    throw new TypeError('Email payload must be JSON serializable');
  }

  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(serialized, 'utf8'),
    cipher.final(),
  ]);

  return {
    iv: iv.toString('base64'),
    ciphertext: ciphertext.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
  };
}

export function decryptEmailPayload<T>(payload: EncryptedEmailPayload, key: Buffer): T {
  assertKey(key);
  const iv = decodeBase64(payload.iv, 'IV');
  const ciphertext = decodeBase64(payload.ciphertext, 'ciphertext');
  const authTag = decodeBase64(payload.authTag, 'authentication tag');
  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
    throw new TypeError('Encrypted email payload has invalid cryptographic fields');
  }

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return JSON.parse(plaintext.toString('utf8')) as T;
}
