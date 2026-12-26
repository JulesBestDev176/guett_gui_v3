import { Injectable } from '@nestjs/common';
import type { ListingInput, ListingSuggestion, MarketArt, MarketColor, MarketSession, OpenShopInput, PhotoInput, SellerCustomer, SellerListing, SellerShop, SellerStats, ShopReview, UpdateListingInput, UpdateShopInput, ZoneInput } from '@guettgui/contracts';
import { addMonths, averageOrNull, marketSlug, searchable, type LocalDate, localDateOf } from '@guettgui/domain';
import { loadConfig } from '../../../config';
import { AuditService, created, touched } from '../../../core/audit.service';
import { Context } from '../../../core/context';
import { conflict, forbidden, notFound, unprocessable } from '../../../core/errors';
import { FarmTime } from '../../../core/farm-time.service';
import { MetaService, checkVersion } from '../../../core/meta.service';
import { abilityFor } from '../../../core/policies';
import { PrismaService, type Db } from '../../../core/prisma.service';
import { IdentityFacade } from '../../identity/facade';
import { SalesFacade } from '../../sales/facade';
import { LISTING_INCLUDE, MarketView } from './market.view';

const MONTHS = 6;
/** Signature des formats acceptés : l'extension annoncée ne suffit pas (SEC-9). */
function matchesFormat(mime: PhotoInput['mime'], b: Buffer): boolean {
  switch (mime) {
    case 'image/jpeg':
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'image/png':
      return b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case 'image/webp':
      return b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP';
  }
}

/** Boutique de l'élevage courant : vitrine, annonces, livraison, chiffres. */
@Injectable()
export class SellerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: IdentityFacade,
    private readonly sales: SalesFacade,
    private readonly view: MarketView,
    private readonly metas: MetaService,
    private readonly audit: AuditService,
    private readonly time: FarmTime,
  ) {}

  async session(): Promise<MarketSession> {
    const { farmId, role, platformAdmin } = Context.get();
    const [user, farm, shop] = await Promise.all([
      this.identity.user(Context.userId()),
      farmId ? this.identity.farm(farmId) : null,
      farmId ? this.prisma.shop.findUnique({ where: { farmId }, select: { id: true, slug: true, name: true } }) : null,
    ]);
    return { user, farm: farm && { id: farm.id, name: farm.name, marketOnly: farm.marketOnly, canSell: !!role && abilityFor(role).can('manage', 'Market') }, shop, admin: platformAdmin === true };
  }

  /** Ouvre la boutique de l'élevage, ou un élevage de boutique seule si la personne n'en a pas (R-BT-2, R-BT-3). */
  async open(input: OpenShopInput): Promise<MarketSession> {
    const ctx = Context.get();
    const userId = Context.userId();
    if (ctx.farmId && !(ctx.role && abilityFor(ctx.role).can('manage', 'Market'))) forbidden();
    const country = await this.identity.country(loadConfig().MARKET_COUNTRY);
    const phone = this.phone(country.countryCode, input.phone);
    const farmId = await this.prisma.tx(async (db) => {
      const farm = ctx.farmId ? await this.identity.farm(ctx.farmId, db) : await this.identity.createMarketFarm(db, { userId, name: input.name, country });
      if (farm.countryCode !== country.countryCode) unprocessable('INVALID_STATE', `La boutique en ligne est ouverte aux élevages du pays suivant : ${country.name}`);
      if (await db.shop.findUnique({ where: { farmId: farm.id }, select: { id: true } })) conflict('INVALID_STATE', 'Votre élevage a déjà sa boutique');
      const { fullName } = await this.identity.user(userId, db);
      const methods = await this.identity.countryPaymentMethods(country.countryCode);
      const shop = await db.shop.create({
        data: {
          farmId: farm.id, createdBy: userId, updatedBy: userId, slug: await this.freeSlug(db, input.name), name: input.name, ownerName: fullName, city: input.city, region: input.region, phone,
          color: input.color, art: input.art, countryCode: country.countryCode, currencyCode: country.defaultCurrency, paymentCodes: methods.slice(0, 1).map((m) => m.code),
          search: searchable(input.name, input.city, input.region, fullName),
        },
      });
      await this.audit.log(db, { entityType: 'Shop', entityId: shop.id, summary: 'a ouvert la boutique en ligne' }, userId, farm.id);
      return farm.id;
    });
    ctx.farmId = farmId;
    ctx.role ??= 'ADMIN';
    return this.session();
  }

  private async freeSlug(db: Db, name: string): Promise<string> {
    const base = marketSlug(name);
    const taken = new Set((await db.shop.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((s) => s.slug));
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    return slug;
  }

  private phone(countryCode: string, raw: string): string {
    return this.identity.phoneIn(countryCode, raw) ?? unprocessable('VALIDATION_FAILED', 'Numéro de téléphone invalide');
  }

  private async mine(db: Db | PrismaService = this.prisma) {
    return (await db.shop.findUnique({ where: { farmId: Context.farmId() } })) ?? notFound('Boutique');
  }

  async shop(): Promise<SellerShop> {
    await this.metas.load();
    const s = await this.mine();
    const [[card], zones, farm] = await Promise.all([
      this.view.shops([s]),
      this.prisma.deliveryZone.findMany({ where: { farmId: s.farmId, active: true }, orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }] }),
      this.identity.farm(s.farmId),
    ]);
    return {
      id: s.id, slug: s.slug, name: s.name, ownerName: s.ownerName, about: s.about, city: s.city, region: s.region, phone: s.phone, color: s.color as MarketColor, art: s.art as MarketArt,
      verified: !!s.verifiedAt, suspendedReason: s.suspendedAt ? (s.suspendReason ?? '') : null, paymentCodes: s.paymentCodes, zones: zones.map((z) => ({ ...this.view.zone(z), meta: this.metas.meta(z) })),
      rating: card!.rating, reviews: card!.reviews, linked: !farm.marketOnly, meta: this.metas.meta(s),
    };
  }

  async update(input: UpdateShopInput): Promise<SellerShop> {
    await this.prisma.tx(async (db) => {
      const s = await this.mine(db);
      checkVersion(s);
      const { phone, paymentCodes, ...rest } = input;
      if (paymentCodes) {
        const known = (await this.identity.countryPaymentMethods(s.countryCode)).map((m) => m.code);
        // Le premier moyen du profil pays reste accepté partout : un panier de plusieurs boutiques peut toujours se payer.
        if (!paymentCodes.includes(known[0]!) || paymentCodes.some((c) => !known.includes(c))) unprocessable('VALIDATION_FAILED', 'Moyens de paiement invalides');
      }
      const next = { ...s, ...rest };
      const done = await db.shop.updateMany({
        where: { id: s.id, farmId: s.farmId, version: s.version },
        data: { ...rest, ...(paymentCodes ? { paymentCodes: [...new Set(paymentCodes)] } : {}), ...(phone ? { phone: this.phone(s.countryCode, phone) } : {}), search: searchable(next.name, next.city, next.region, next.ownerName), ...touched() },
      });
      if (!done.count) conflict('VERSION_CONFLICT', 'Quelqu’un a modifié la boutique entre-temps');
      await this.audit.log(db, { entityType: 'Shop', entityId: s.id, action: 'UPDATE', summary: 'a modifié la boutique en ligne' });
    });
    return this.shop();
  }

  async addZone(input: ZoneInput): Promise<SellerShop> {
    await this.prisma.tx(async (db) => {
      const s = await this.mine(db);
      const z = await db.deliveryZone.create({ data: { ...created(), shopId: s.id, name: input.name, feeMinor: input.feeMinor, delay: input.delay ?? '' } });
      await this.audit.log(db, { entityType: 'DeliveryZone', entityId: z.id, summary: `a ajouté la zone de livraison ${z.name}` });
    });
    return this.shop();
  }

  async removeZone(id: string): Promise<SellerShop> {
    await this.prisma.tx(async (db) => {
      const done = await db.deliveryZone.updateMany({ where: { id, farmId: Context.farmId(), active: true }, data: { active: false, ...touched() } });
      if (!done.count) notFound('Zone de livraison');
      await this.audit.log(db, { entityType: 'DeliveryZone', entityId: id, action: 'UPDATE', summary: 'a retiré une zone de livraison' });
    });
    return this.shop();
  }

  // ---- Annonces ----

  async listings(): Promise<SellerListing[]> {
    await this.metas.load();
    const rows = await this.prisma.listing.findMany({ where: { farmId: Context.farmId(), status: { not: 'ARCHIVED' } }, include: LISTING_INCLUDE, orderBy: { createdAt: 'desc' }, take: 1000 });
    return rows.map((l) => this.view.sellerListing(l));
  }

  private async one(id: string): Promise<SellerListing> {
    await this.metas.load();
    const l = await this.prisma.listing.findFirst({ where: { id, farmId: Context.farmId() }, include: LISTING_INCLUDE });
    return l ? this.view.sellerListing(l) : notFound('Annonce');
  }

  async createListing(input: ListingInput): Promise<SellerListing> {
    const { photos, ...data } = input;
    const id = await this.prisma.tx(async (db) => {
      const s = await this.mine(db);
      const l = await db.listing.create({ data: { ...data, ...created(), shopId: s.id, search: await this.listingSearch(db, data) } });
      await this.attach(db, l.id, photos);
      await this.audit.log(db, { entityType: 'Listing', entityId: l.id, summary: `a mis en vente ${l.title}` });
      return l.id;
    });
    return this.one(id);
  }

  async updateListing(id: string, input: UpdateListingInput): Promise<SellerListing> {
    const { photos, ...data } = input;
    await this.prisma.tx(async (db) => {
      const l = await db.listing.findFirst({ where: { id, farmId: Context.farmId(), status: { not: 'ARCHIVED' } } });
      if (!l) notFound('Annonce');
      checkVersion(l);
      const done = await db.listing.updateMany({ where: { id, farmId: l.farmId, version: l.version }, data: { ...data, search: await this.listingSearch(db, { ...l, ...data }), ...touched() } });
      if (!done.count) conflict('VERSION_CONFLICT', 'Quelqu’un a modifié cette annonce entre-temps');
      if (photos) await this.attach(db, id, photos);
      await this.audit.log(db, { entityType: 'Listing', entityId: id, action: 'UPDATE', summary: `a modifié l’annonce ${data.title ?? l.title}` });
    });
    return this.one(id);
  }

  private async listingSearch(db: Db, l: { title: string; detail: string; categoryCode: string }): Promise<string> {
    const category = await db.marketCategory.findFirst({ where: { code: l.categoryCode, active: true } });
    if (!category) unprocessable('VALIDATION_FAILED', 'Rayon inconnu');
    return searchable(l.title, l.detail, category.label);
  }

  /** Relie les photos dans l'ordre donné ; une photo retirée reste en base, détachée. */
  private async attach(db: Db, listingId: string, photos: string[]): Promise<void> {
    const farmId = Context.farmId();
    const found = await db.listingPhoto.count({ where: { id: { in: photos }, farmId, OR: [{ listingId: null }, { listingId }] } });
    if (found !== new Set(photos).size || found !== photos.length) unprocessable('VALIDATION_FAILED', 'Photo introuvable');
    await db.listingPhoto.updateMany({ where: { farmId, listingId, id: { notIn: photos } }, data: { listingId: null } });
    for (const [sort, id] of photos.entries()) await db.listingPhoto.updateMany({ where: { id, farmId }, data: { listingId, sort } });
  }

  async addPhoto(input: PhotoInput): Promise<{ id: string }> {
    await this.mine();
    const data = Buffer.from(input.data, 'base64');
    if (!matchesFormat(input.mime, data)) unprocessable('VALIDATION_FAILED', 'Cette image ne s’ouvre pas : essayez en JPEG ou PNG');
    return this.prisma.listingPhoto.create({ data: { farmId: Context.farmId(), createdBy: Context.userId(), mime: input.mime, data }, select: { id: true } });
  }

  /** Jamais sous zéro, même avec deux appareils en même temps (R-BT-5). */
  async moveStock(id: string, delta: number): Promise<SellerListing> {
    const done = await this.prisma.listing.updateMany({ where: { id, farmId: Context.farmId(), status: { not: 'ARCHIVED' }, stock: { gte: Math.max(0, -delta) } }, data: { stock: { increment: delta }, ...touched() } });
    if (!done.count) {
      await this.one(id);
      conflict('INSUFFICIENT_AVAILABLE', 'Le stock ne peut pas passer sous zéro');
    }
    return this.one(id);
  }

  /** Une annonce retirée par la plateforme ne se remet pas en ligne toute seule (R-BT-10). */
  async setStatus(id: string, status: 'ACTIVE' | 'HIDDEN' | 'ARCHIVED'): Promise<SellerListing> {
    await this.prisma.tx(async (db) => {
      const l = await db.listing.findFirst({ where: { id, farmId: Context.farmId() } });
      if (!l) notFound('Annonce');
      const done = await db.listing.updateMany({ where: { id, farmId: l.farmId, status: { in: status === 'ARCHIVED' ? ['ACTIVE', 'HIDDEN', 'BLOCKED'] : ['ACTIVE', 'HIDDEN'] } }, data: { status, ...touched() } });
      if (!done.count) conflict('INVALID_STATE', 'Cette annonce a été retirée par Ngunu gui : écrivez-nous');
      const verb = { ACTIVE: 'a remis en ligne', HIDDEN: 'a masqué', ARCHIVED: 'a retiré' }[status];
      await this.audit.log(db, { entityType: 'Listing', entityId: id, action: 'UPDATE', summary: `${verb} l’annonce ${l.title}` });
    });
    return this.one(id);
  }

  /** Lots et œufs prêts dans l'application, à proposer en annonces ; rien pour une boutique seule. */
  async suggestions(): Promise<ListingSuggestion[]> {
    return Context.get().marketOnly ? [] : this.sales.readyToSell();
  }

  // ---- Chiffres ----

  async stats(): Promise<SellerStats> {
    const farmId = Context.farmId();
    const [today, zone, orders, views] = await Promise.all([
      this.time.today(), this.time.timezone(),
      this.prisma.marketOrder.findMany({ where: { farmId, status: { not: 'CANCELLED' } }, select: { totalMinor: true, deliveredAt: true, lines: { select: { listingId: true, title: true, quantity: true, unitPriceMinor: true } } }, orderBy: { createdAt: 'desc' } }),
      this.prisma.listing.aggregate({ where: { farmId }, _sum: { views: true } }),
    ]);
    const first = `${today.slice(0, 7)}-01` as LocalDate;
    const months = Array.from({ length: MONTHS }, (_, i) => ({ month: addMonths(first, i - MONTHS + 1).slice(0, 7), amountMinor: 0 }));
    const best = new Map<string, SellerStats['best'][number]>();
    for (const o of orders) {
      const month = o.deliveredAt && months.find((m) => m.month === localDateOf(o.deliveredAt!, zone).slice(0, 7));
      if (month) month.amountMinor += o.totalMinor;
      for (const l of o.lines) {
        const b = best.get(l.listingId) ?? { listingId: l.listingId, title: l.title, quantity: 0, amountMinor: 0 };
        b.quantity += l.quantity;
        b.amountMinor += l.quantity * l.unitPriceMinor;
        best.set(l.listingId, b);
      }
    }
    return {
      months, views: views._sum.views ?? 0,
      averageOrderMinor: averageOrNull(orders.reduce((t, o) => t + o.totalMinor, 0), orders.length),
      best: [...best.values()].sort((a, b) => b.amountMinor - a.amountMinor).slice(0, 8),
    };
  }

  async customers(): Promise<SellerCustomer[]> {
    const rows = await this.prisma.marketOrder.findMany({ where: { farmId: Context.farmId() }, select: { customerName: true, phone: true, address: true, region: true, status: true, totalMinor: true }, orderBy: { createdAt: 'desc' } });
    const out = new Map<string, SellerCustomer>();
    for (const o of rows) {
      const c = out.get(o.phone) ?? { name: o.customerName, phone: o.phone, place: '', orders: 0, amountMinor: 0 };
      c.place ||= [o.address, o.region].filter(Boolean).join(', ');
      c.orders++;
      if (o.status !== 'CANCELLED') c.amountMinor += o.totalMinor;
      out.set(o.phone, c);
    }
    return [...out.values()];
  }

  async reviews(): Promise<ShopReview[]> {
    return this.view.reviews({ farmId: Context.farmId() }, 200);
  }
}
