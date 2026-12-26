import { z } from 'zod';
import { amountMinor, nonNegInt, posInt, shortText, uuid, type WithMeta } from './common';
import type { CurrencyInfo } from './farm';

/** Palette et dessins proposés aux boutiques : des codes, l'écran choisit les teintes et les tracés. */
export const MARKET_COLORS = ['lemon', 'sun', 'coral', 'sky', 'rose', 'mint', 'sand'] as const;
export type MarketColor = (typeof MARKET_COLORS)[number];
export const MARKET_ARTS = ['rooster', 'hen', 'chick', 'guineafowl', 'sheep', 'ram', 'goat', 'cow', 'rabbit', 'feed', 'basket'] as const;
export type MarketArt = (typeof MARKET_ARTS)[number];
export const LISTING_PHOTOS_MAX = 5;
export const LISTING_SORTS = ['popular', 'recent', 'price-asc', 'price-desc'] as const;
export type ListingSort = (typeof LISTING_SORTS)[number];
export type MarketOrderStatusCode = 'PLACED' | 'CONFIRMED' | 'READY' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
export type ListingStatus = 'ACTIVE' | 'HIDDEN' | 'BLOCKED' | 'ARCHIVED';

const color = z.enum(MARKET_COLORS);
const art = z.enum(MARKET_ARTS);
const phoneInput = z.string().trim().min(6).max(30);
const longText = z.string().trim().max(1000);

// ---- Comptes ----

const phoneCode = z.string().regex(/^\d{6}$/, 'Six chiffres');

/** Code envoyé par WhatsApp pour prouver un numéro (R-BT-11). */
export const phoneCodeInput = z.object({ phone: phoneInput, purpose: z.enum(['REGISTER', 'RESET']) }).strict();
export type PhoneCodeInput = z.infer<typeof phoneCodeInput>;
export interface PhoneCodeSent {
  sent: true;
  expiresInMinutes: number;
  resendInSeconds: number;
}
export const phoneResetInput = z.object({ phone: phoneInput, code: phoneCode, password: z.string().min(8).max(200) }).strict();
export type PhoneResetInput = z.infer<typeof phoneResetInput>;

/** Compte d'acheteur : une personne, sans élevage (R-BT-1). */
export const marketRegisterInput = z.object({ fullName: shortText, identifier: z.string().trim().min(3).max(120), password: z.string().min(8).max(200), code: phoneCode.optional(), acceptTerms: z.literal(true) }).strict();
export type MarketRegisterInput = z.infer<typeof marketRegisterInput>;

/** Qui est connecté à la boutique en ligne et ce qu'il peut y faire. */
export interface MarketSession {
  user: { id: string; fullName: string; phone: string | null; email: string | null };
  /** Présent si la personne appartient à un élevage. `canSell` : son rôle permet de tenir la boutique. */
  farm: { id: string; name: string; marketOnly: boolean; canSell: boolean } | null;
  shop: { id: string; slug: string; name: string } | null;
  admin: boolean;
}

// ---- Public ----

export interface MarketCategory {
  code: string;
  label: string;
  color: MarketColor;
  art: MarketArt;
}

export interface MarketConfig {
  /** Un code WhatsApp est demandé pour un compte ouvert avec un téléphone. */
  phoneCodes: boolean;
  country: { code: string; name: string; phonePrefix: string; phoneExample: string; locale: string };
  currency: CurrencyInfo;
  regions: string[];
  paymentMethods: Array<{ code: string; label: string }>;
  categories: Array<MarketCategory & { listings: number }>;
}

export interface ShopCard {
  id: string;
  slug: string;
  name: string;
  ownerName: string;
  city: string;
  region: string;
  color: MarketColor;
  art: MarketArt;
  verified: boolean;
  /** `null` tant que personne n'a donné d'avis. */
  rating: number | null;
  reviews: number;
  listings: number;
}

export interface MarketZone {
  id: string;
  name: string;
  feeMinor: number;
  delay: string;
}

export interface ListingCard {
  id: string;
  title: string;
  detail: string;
  priceMinor: number;
  stock: number;
  categoryCode: string;
  color: MarketColor;
  art: MarketArt;
  photos: string[];
  shop: { id: string; slug: string; name: string; city: string };
}

export interface ShopReview {
  id: string;
  authorName: string;
  rating: number;
  body: string;
  about: string;
  createdAt: string;
}

export interface ShopPublic extends ShopCard {
  about: string;
  phone: string;
  since: string;
  zones: MarketZone[];
  paymentCodes: string[];
  items: ListingCard[];
  lastReviews: ShopReview[];
}

export interface ListingPublic extends ListingCard {
  about: string;
  seller: Omit<ShopPublic, 'items' | 'lastReviews'>;
  lastReviews: ShopReview[];
  similar: ListingCard[];
}

export interface ListingPage {
  items: ListingCard[];
  total: number;
  page: number;
  pageSize: number;
}

export const checkoutInput = z.object({
  customerName: shortText,
  phone: phoneInput,
  region: z.string().trim().max(120).default(''),
  address: z.string().trim().max(300).default(''),
  note: longText.default(''),
  paymentCode: z.string().trim().min(1).max(40),
  orders: z.array(z.object({
    shopId: uuid,
    /** `null` : retrait à la ferme. */
    zoneId: uuid.nullable(),
    /** Total vu par l'acheteur : la commande est refusée si le prix a changé entre-temps (R-BT-4). */
    expectedTotalMinor: amountMinor,
    lines: z.array(z.object({ listingId: uuid, quantity: posInt.max(100_000) }).strict()).min(1).max(50),
  }).strict()).min(1).max(20),
}).strict()
  .refine((v) => new Set(v.orders.map((o) => o.shopId)).size === v.orders.length, { path: ['orders'], message: 'Une seule commande par boutique' })
  .refine((v) => v.orders.every((o) => new Set(o.lines.map((l) => l.listingId)).size === o.lines.length), { path: ['orders'], message: 'Annonce en double' })
  .refine((v) => v.orders.every((o) => !o.zoneId) || (v.region.length > 0 && v.address.length > 0), { path: ['address'], message: 'Indiquez où livrer' });
export type CheckoutInput = z.input<typeof checkoutInput>;
export type CheckoutData = z.output<typeof checkoutInput>;

/** Suivre, annuler ou noter sans compte : le numéro de commande et le téléphone donné (R-BT-7). */
export const orderAccessInput = z.object({ code: z.string().trim().min(3).max(20), phone: phoneInput }).strict();
export type OrderAccessInput = z.infer<typeof orderAccessInput>;
export const reviewInput = orderAccessInput.extend({ rating: z.number().int().min(1).max(5), body: longText.default('') }).strict();
export type ReviewInput = z.input<typeof reviewInput>;

export interface MarketOrderLine {
  listingId: string;
  title: string;
  detail: string;
  unitPriceMinor: number;
  quantity: number;
  color: MarketColor;
  art: MarketArt;
  photo: string | null;
}

export interface MarketOrderView {
  id: string;
  code: string;
  status: MarketOrderStatusCode;
  createdAt: string;
  customerName: string;
  phone: string;
  region: string;
  address: string;
  note: string | null;
  paymentLabel: string;
  zoneName: string | null;
  subtotalMinor: number;
  feeMinor: number;
  totalMinor: number;
  cancelReason: string | null;
  reviewed: boolean;
  lines: MarketOrderLine[];
  events: Array<{ status: MarketOrderStatusCode; at: string }>;
  shop: { id: string; slug: string; name: string; phone: string; city: string };
}

export const contactInput = z.object({ name: shortText, phone: phoneInput, subject: shortText, body: z.string().trim().min(1).max(2000) }).strict();
export type ContactInput = z.infer<typeof contactInput>;

// ---- Acheteur connecté ----

export const buyerAddress = z.object({ name: shortText, region: z.string().trim().max(120), text: z.string().trim().min(1).max(300) }).strict();
export type BuyerAddress = z.infer<typeof buyerAddress>;
export const buyerInput = z.object({ fullName: shortText, favorites: z.array(uuid).max(200), addresses: z.array(buyerAddress).max(10) }).partial().strict();
export type BuyerInput = z.infer<typeof buyerInput>;

export interface BuyerPage {
  favorites: ListingCard[];
  addresses: BuyerAddress[];
  orders: MarketOrderView[];
}

// ---- Vendeur ----

const shopFields = { name: shortText, city: shortText, region: shortText, phone: phoneInput, color, art };
export const openShopInput = z.object(shopFields).strict();
export type OpenShopInput = z.infer<typeof openShopInput>;
export const updateShopInput = z.object({ ...shopFields, about: longText, paymentCodes: z.array(z.string().max(40)).min(1).max(20) }).partial().strict();
export type UpdateShopInput = z.infer<typeof updateShopInput>;

export const zoneInput = z.object({ name: shortText, feeMinor: amountMinor, delay: z.string().trim().max(60).default('') }).strict();
export type ZoneInput = z.input<typeof zoneInput>;

const listingFields = { title: shortText, detail: z.string().trim().max(120), about: longText, categoryCode: z.string().min(1).max(40), priceMinor: amountMinor.max(2_000_000_000), stock: nonNegInt.max(1_000_000), color, art, photos: z.array(uuid).max(LISTING_PHOTOS_MAX) };
export const listingInput = z.object(listingFields).strict();
export type ListingInput = z.infer<typeof listingInput>;
export const updateListingInput = listingInput.partial().strict();
export type UpdateListingInput = z.infer<typeof updateListingInput>;
export const listingStockInput = z.object({ delta: z.number().int().min(-1_000_000).max(1_000_000) }).strict();
export type ListingStockInput = z.infer<typeof listingStockInput>;
export const listingStatusInput = z.object({ status: z.enum(['ACTIVE', 'HIDDEN', 'ARCHIVED']) }).strict();
export type ListingStatusInput = z.infer<typeof listingStatusInput>;

/** Photo déjà réduite par l'appareil, en base64. */
export const photoInput = z.object({ mime: z.enum(['image/jpeg', 'image/png', 'image/webp']), data: z.string().min(16).max(900_000).regex(/^[A-Za-z0-9+/]+={0,2}$/) }).strict();
export type PhotoInput = z.infer<typeof photoInput>;

export const moveOrderInput = z.object({ status: z.enum(['CONFIRMED', 'READY', 'SHIPPED', 'DELIVERED', 'CANCELLED']), reason: z.string().trim().max(300).optional() }).strict();
export type MoveOrderInput = z.infer<typeof moveOrderInput>;

export interface SellerListing extends ListingCard, WithMeta {
  about: string;
  status: ListingStatus;
  views: number;
}

export interface SellerOrder extends MarketOrderView, WithMeta {}

export interface SellerShop extends WithMeta {
  id: string;
  slug: string;
  name: string;
  ownerName: string;
  about: string;
  city: string;
  region: string;
  phone: string;
  color: MarketColor;
  art: MarketArt;
  verified: boolean;
  suspendedReason: string | null;
  paymentCodes: string[];
  zones: Array<MarketZone & WithMeta>;
  rating: number | null;
  reviews: number;
  /** L'élevage utilise aussi l'application de gestion : ses lots prêts sont proposés en annonces. */
  linked: boolean;
}

/** Ce que l'application de gestion sait déjà disponible à la vente. */
export interface ListingSuggestion {
  title: string;
  detail: string;
  stock: number;
  priceMinor: number | null;
}

export interface SellerStats {
  months: Array<{ month: string; amountMinor: number }>;
  /** R-BT-9 : `null` tant qu'il n'y a pas de commande. */
  averageOrderMinor: number | null;
  views: number;
  best: Array<{ listingId: string; title: string; quantity: number; amountMinor: number }>;
}

export interface SellerCustomer {
  name: string;
  phone: string;
  place: string;
  orders: number;
  amountMinor: number;
}

// ---- Administration ----

export interface AdminShop extends ShopCard {
  phone: string;
  createdAt: string;
  reviewed: boolean;
  suspendedReason: string | null;
  marketOnly: boolean;
  amountMinor: number;
}

export interface AdminMarketOverview {
  pending: AdminShop[];
  shops: number;
  listings: number;
  orders: number;
  amountMinor: number;
  messages: number;
  top: AdminShop[];
}

export interface AdminListing extends ListingCard {
  status: ListingStatus;
}

export interface AdminMessage {
  id: string;
  name: string;
  phone: string;
  subject: string;
  body: string;
  createdAt: string;
  handled: boolean;
}

export const reviewShopInput = z.object({ verified: z.boolean() }).strict();
export type ReviewShopInput = z.infer<typeof reviewShopInput>;
export const suspendShopInput = z.object({ reason: z.string().trim().min(3).max(300) }).strict();
export type SuspendShopInput = z.infer<typeof suspendShopInput>;
export const blockListingInput = z.object({ blocked: z.boolean() }).strict();
export type BlockListingInput = z.infer<typeof blockListingInput>;
