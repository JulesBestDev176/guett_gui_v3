import { MARKET_NAMES, type MarketLanguage } from '@guettgui/domain';

interface Online {
  title: string;
  /** Dernier jour en ligne, déjà écrit dans la langue. */
  day: string;
  extended: boolean;
}

/** Un titre saisi dans l'autre écriture garde son sens de lecture. */
const quoted = (title: string) => `«\u2068${title}\u2069»`;

/** Messages WhatsApp aux vendeurs, dans leur langue (R-PA-8, R-PA-13). */
export const AD_TEXTS: Record<MarketLanguage, { online(m: Online): string; refused(m: { title: string; reason: string }): string; reminder(m: { title: string; day: string }): string }> = {
  fr: {
    online: ({ title, day, extended }) => `${MARKET_NAMES.fr} : votre annonce « ${title} » est ${extended ? 'prolongée' : 'en ligne'} jusqu’au ${day}.`,
    refused: ({ title, reason }) => `${MARKET_NAMES.fr} : nous n’avons pas pu valider le paiement de votre annonce « ${title} ». Motif : ${reason}.`,
    reminder: ({ title, day }) => `${MARKET_NAMES.fr} : votre annonce « ${title} » se termine le ${day}. Vous pouvez la prolonger.`,
  },
  ar: {
    online: ({ title, day, extended }) => `${MARKET_NAMES.ar}: ${extended ? 'تم تمديد إعلانك' : 'إعلانك منشور على الموقع'} ${quoted(title)} حتى ${day}.`,
    refused: ({ title, reason }) => `${MARKET_NAMES.ar}: لم نتمكن من تأكيد دفع إعلانك ${quoted(title)}. السبب: \u2068${reason}\u2069.`,
    reminder: ({ title, day }) => `${MARKET_NAMES.ar}: ينتهي إعلانك ${quoted(title)} في ${day}. يمكنك تمديده.`,
  },
};
