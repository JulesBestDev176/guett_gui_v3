import type { CurrencyInfo, SubscriptionEventType, SubscriptionStateCode, SubscriptionView } from '@guettgui/contracts';
import { formatMoney, money } from '@guettgui/domain';

export const STATES: Array<{ code: SubscriptionStateCode; label: string; plural: string; badge: string }> = [
  { code: 'ACTIVE', label: 'Actif', plural: 'Actifs', badge: '' },
  { code: 'TRIAL', label: 'Essai', plural: 'En essai', badge: 'badge-plain' },
  { code: 'GRACE', label: 'À renouveler', plural: 'À renouveler', badge: 'badge-soon' },
  { code: 'EXPIRED', label: 'Expiré', plural: 'Expirés', badge: 'badge-bad' },
  { code: 'FREE', label: 'Offert', plural: 'Offerts', badge: 'badge-plain' },
  { code: 'SUSPENDED', label: 'Suspendu', plural: 'Suspendus', badge: 'badge-bad' },
];
export const stateOf = (code: SubscriptionStateCode) => STATES.find((s) => s.code === code)!;

export const EVENTS: Record<SubscriptionEventType, string> = {
  TRIAL_STARTED: 'Début de l’essai',
  RENEWED: 'Renouvellement',
  SEATS_CHANGED: 'Changement de places',
  OFFERED: 'Abonnement offert',
  SUSPENDED: 'Accès suspendu',
  RESUMED: 'Accès rétabli',
  PASSWORD_LINK: 'Lien de mot de passe',
};

export const amount = (minor: number, c: CurrencyInfo) => formatMoney(money(minor, c.code), 'fr', c);
export const day = (d: string | null) => (d ? new Intl.DateTimeFormat('fr', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`)) : '');
export const moment = (iso: string | null) => (iso ? new Intl.DateTimeFormat('fr', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : 'jamais');
export const people = (n: number) => `${n} ${n > 1 ? 'collaborateurs' : 'collaborateur'}`;
export const months = (n: number) => `${n} mois`;

export function endText(s: SubscriptionView): string {
  if (!s.endsOn || s.daysLeft === null) return 'Sans date de fin';
  if (s.daysLeft > 1) return `${day(s.endsOn)}, dans ${s.daysLeft} jours`;
  if (s.daysLeft === 1) return `${day(s.endsOn)}, demain`;
  if (s.daysLeft === 0) return `${day(s.endsOn)}, aujourd’hui`;
  return `${day(s.endsOn)}, il y a ${-s.daysLeft} ${s.daysLeft === -1 ? 'jour' : 'jours'}`;
}

/** Montant saisi (unité courante) ↔ plus petite unité de la devise. */
export const toMinor = (value: number, c: CurrencyInfo) => Math.round(value * 10 ** c.minorUnits);
export const toMajor = (minor: number, c: CurrencyInfo) => minor / 10 ** c.minorUnits;

export const whatsapp = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

export function reminder(farm: string, owner: string, s: SubscriptionView): string {
  const first = owner.split(' ')[0];
  const when = s.state === 'EXPIRED' ? `est terminé depuis le ${day(s.endsOn)}` : (s.daysLeft ?? 0) < 0 ? `s’est terminé le ${day(s.endsOn)}. Les saisies seront bloquées le ${day(s.locksOn)}` : `se termine le ${day(s.endsOn)}`;
  return `Bonjour ${first}, l’abonnement Ngunu gui de « ${farm} » ${when}. Voulez-vous le renouveler ?`;
}
