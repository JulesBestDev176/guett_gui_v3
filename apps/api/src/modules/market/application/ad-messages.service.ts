import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { addDays, dateLocale, marketLanguage, minutesUntilDay, type LocalDate } from '@guettgui/domain';
import { loadConfig } from '../../../config';
import { fromLocal, toLocal } from '../../../core/dates';
import { type Db, PrismaService } from '../../../core/prisma.service';
import { WhatsAppService } from '../../whatsapp/whatsapp.service';
import { type AdMoment, AdSettingsService } from './ad-settings.service';
import { AD_TEXTS } from './ad-texts';
import { online } from './ad.view';

const POLL_MS = 30_000;
const BATCH = 50;
const MAX_ATTEMPTS = 5;
const RETRY_MS = 5 * 60_000;
const REMINDER = 'reminder';

interface AdRef {
  id: string;
  title: string;
  language: string;
}

/** Messages WhatsApp aux annonceurs : écrits avec l'action, envoyés ensuite, repris si Relayio ne répond pas (R-PA-8). */
@Injectable()
export class AdMessagesService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('AdMessages');
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(private readonly prisma: PrismaService, private readonly whatsapp: WhatsAppService, private readonly settings: AdSettingsService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.run(), loadConfig().NODE_ENV === 'test' ? 300 : POLL_MS);
  }
  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  async published(db: Db, at: AdMoment, ad: AdRef, paymentId: string, endsOn: LocalDate, extended: boolean): Promise<void> {
    await this.add(db, at, ad.id, `online:${paymentId}`, AD_TEXTS[marketLanguage(ad.language)].online({ title: ad.title, day: this.day(at, endsOn, ad), extended }) + this.link(at, `annonces/${ad.id}`));
  }

  async refused(db: Db, at: AdMoment, ad: AdRef, paymentId: string, reason: string): Promise<void> {
    await this.add(db, at, ad.id, `refused:${paymentId}`, AD_TEXTS[marketLanguage(ad.language)].refused({ title: ad.title, reason }) + this.link(at, 'mes-annonces'));
  }

  private async add(db: Db, { now }: AdMoment, adId: string, dedupeKey: string, text: string): Promise<void> {
    if (!this.whatsapp.enabled) return;
    await db.adMessage.createMany({ data: { adId, dedupeKey, text, nextAttemptAt: now }, skipDuplicates: true });
  }

  /** Vide tant que l'administration n'a pas donné l'adresse du site. */
  private link({ settings: { siteUrl } }: AdMoment, path: string): string {
    return siteUrl ? ` ${siteUrl.replace(/\/+$/, '')}/${path}` : '';
  }
  private day({ country }: AdMoment, d: LocalDate, { language }: Pick<AdRef, 'language'>): string {
    return new Intl.DateTimeFormat(dateLocale(marketLanguage(language), country.defaultLocale), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(fromLocal(d));
  }

  private async run(): Promise<void> {
    if (this.running || !this.whatsapp.enabled) return;
    this.running = true;
    try {
      await this.remind();
      await this.sendDue();
    } catch (e) {
      this.log.error(`Envoi interrompu : ${e instanceof Error ? e.name : 'erreur'}`);
    } finally {
      this.running = false;
    }
  }

  /** Une seule fois par date de fin, et le matin si le jour vient de changer. */
  private async remind(): Promise<void> {
    const at = await this.settings.moment();
    const { now, today } = at;
    const ads = await this.prisma.classifiedAd.findMany({
      where: { ...online(today), endsOn: { gte: fromLocal(today), lte: fromLocal(addDays(today, at.settings.reminderDays)) }, payments: { none: { status: 'PENDING' } } },
      select: { id: true, title: true, language: true, endsOn: true, messages: { where: { dedupeKey: { startsWith: `${REMINDER}:` } }, select: { dedupeKey: true } } },
    });
    const nextAttemptAt = new Date(now.getTime() + minutesUntilDay(at.time) * 60_000);
    for (const ad of ads) {
      const endsOn = toLocal(ad.endsOn)!;
      const dedupeKey = `${REMINDER}:${ad.id}:${endsOn}`;
      if (ad.messages.some((m) => m.dedupeKey === dedupeKey)) continue;
      const text = AD_TEXTS[marketLanguage(ad.language)].reminder({ title: ad.title, day: this.day(at, endsOn, ad) }) + this.link(at, 'mes-annonces');
      await this.prisma.adMessage.createMany({ data: { adId: ad.id, dedupeKey, text, nextAttemptAt }, skipDuplicates: true });
    }
  }

  private async sendDue(): Promise<void> {
    const { now, today } = await this.settings.moment();
    const due = await this.prisma.adMessage.findMany({ where: { status: 'PENDING', nextAttemptAt: { lte: now } }, include: { ad: { select: { phone: true, decision: true, endsOn: true } } }, orderBy: { nextAttemptAt: 'asc' }, take: BATCH });
    for (const m of due) {
      const attempts = m.attempts + 1;
      // La réservation empêche deux instances d'envoyer le même message.
      const mine = await this.prisma.adMessage.updateMany({ where: { id: m.id, status: 'PENDING', attempts: m.attempts }, data: { attempts, nextAttemptAt: new Date(now.getTime() + attempts * RETRY_MS) } });
      if (!mine.count) continue;
      const stale = m.dedupeKey.startsWith(`${REMINDER}:`) && (m.ad.decision !== 'OPEN' || !m.dedupeKey.endsWith(`:${toLocal(m.ad.endsOn)}`) || toLocal(m.ad.endsOn)! < today);
      if (stale) {
        await this.prisma.adMessage.update({ where: { id: m.id }, data: { status: 'CANCELLED' } });
        continue;
      }
      try {
        await this.whatsapp.sendText(m.id, m.ad.phone, m.text);
        await this.prisma.adMessage.update({ where: { id: m.id }, data: { status: 'SENT', sentAt: now } });
      } catch {
        if (attempts >= MAX_ATTEMPTS) await this.prisma.adMessage.update({ where: { id: m.id }, data: { status: 'FAILED' } });
      }
    }
  }
}
