import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';

/** Numéro saisi → E.164 selon le pays (ADR 0012) ; null si invalide. */
export function toE164(raw: string, country: string): string | null {
  const p = parsePhoneNumberFromString(raw.trim(), country as CountryCode);
  return p?.isValid() ? p.number : null;
}

export function isEmail(identifier: string): boolean {
  return identifier.includes('@');
}
