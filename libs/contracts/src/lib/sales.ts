import { z } from 'zod';
import { amountMinor, localDate, note, posInt, shortText, type ActorRef, type WithMeta } from './common';

export interface Customer extends WithMeta {
  id: string;
  name: string;
  phone: string | null;
  zone: string | null;
  channelId: string | null;
  channelLabel: string | null;
  notes: string | null;
  balanceMinor: number;
  ordersCount: number;
}

export const ageBracketInput = z.object({
  code: z.string().min(1).max(20),
  minDays: z.number().int().min(0),
  maxDays: z.number().int().positive().nullable(),
  label: shortText,
}).strict();
export type AgeBracketInput = z.infer<typeof ageBracketInput>;

export const customerInput = z.object({
  name: shortText,
  phone: z.string().trim().max(30).optional(),
  zone: z.string().trim().max(80).optional(),
  channelId: z.string().uuid().optional(),
  notes: note,
}).strict();
export type CustomerInput = z.infer<typeof customerInput>;

export interface AgeBracketDto {
  id: string;
  code: string;
  label: string;
  minDays: number;
  maxDays: number | null;
}

export type ProductKind = 'BIRD' | 'HATCHING_EGG' | 'TABLE_EGG';

export interface PriceItemDto extends WithMeta {
  id: string;
  breedId: string | null;
  product: ProductKind;
  ageBracketId: string | null;
  sex: 'MIXED' | 'MALE' | 'FEMALE';
  unitPriceMinor: number;
  validFrom: string;
  validTo: string | null;
}

export const priceInput = z.object({
  breedId: z.string().uuid().nullable(),
  product: z.enum(['BIRD', 'HATCHING_EGG', 'TABLE_EGG']),
  ageBracketId: z.string().uuid().nullable(),
  sex: z.enum(['MIXED', 'MALE', 'FEMALE']),
  unitPriceMinor: amountMinor,
  validFrom: localDate,
}).strict();
export type PriceInput = z.infer<typeof priceInput>;

export interface AvailabilityRow {
  breedId: string;
  product: ProductKind;
  ageBracketId: string | null;
  label: string;
  certain: number;
  forecast: number;
  reserved: number;
  /** Lignes de commande comptées dans `reserved`. */
  reservedLineIds: string[];
  available: number;
  includesForecast: boolean;
  unitPriceMinor: number | null;
}

export type OrderStatus = 'DRAFT' | 'RESERVED' | 'CONFIRMED' | 'PARTIALLY_DELIVERED' | 'DELIVERED' | 'CANCELLED';

export interface OrderLine {
  id: string;
  breedId: string;
  product: ProductKind;
  ageBracketId: string | null;
  label: string;
  sex: 'MIXED' | 'MALE' | 'FEMALE';
  quantity: number;
  delivered: number;
  unitPriceMinor: number;
  wantedOn: string;
  reservedOn: { kind: 'LOT' | 'BATCH' | 'EGGS' | 'WAITLIST'; ref: string | null } | null;
}

export interface Payment {
  id: string;
  date: string;
  amountMinor: number;
  methodId: string;
  methodLabel: string;
  reference: string | null;
  receivedBy: ActorRef;
  cancelledAt: string | null;
}

export interface Delivery {
  id: string;
  date: string;
  lines: Array<{ lineId: string; quantity: number }>;
  deliveredBy: ActorRef;
}

export interface Order extends WithMeta {
  id: string;
  code: string;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  status: OrderStatus;
  wantedOn: string;
  lines: OrderLine[];
  payments: Payment[];
  deliveries: Delivery[];
  totalMinor: number;
  paidMinor: number;
  deliveredMinor: number;
  restMinor: number;
  takenBy: ActorRef;
  isLate: boolean;
  quickSale: boolean;
}

const lineInput = z.object({
  breedId: z.string().uuid(),
  product: z.enum(['BIRD', 'HATCHING_EGG', 'TABLE_EGG']),
  ageBracketId: z.string().uuid().nullable(),
  sex: z.enum(['MIXED', 'MALE', 'FEMALE']).default('MIXED'),
  quantity: posInt.max(100000),
  unitPriceMinor: amountMinor.optional(),
  priceReason: note,
});

export const orderInput = z.object({
  customerId: z.string().uuid().optional(),
  newCustomer: z.object({ name: shortText, phone: z.string().trim().max(30).optional(), channelId: z.string().uuid().optional() }).optional(),
  wantedOn: localDate,
  lines: z.array(lineInput).min(1),
  deposit: z.object({ amountMinor: amountMinor, methodId: z.string().uuid(), reference: z.string().max(60).optional() }).optional(),
  notes: note,
}).strict().refine((o) => !!o.customerId || !!o.newCustomer, { message: 'Choisissez un client', path: ['customerId'] });
export type OrderInput = z.infer<typeof orderInput>;

export const paymentInput = z.object({
  date: localDate,
  amountMinor: z.number().int().min(1),
  methodId: z.string().uuid(),
  reference: z.string().max(60).optional(),
}).strict();
export type PaymentInput = z.infer<typeof paymentInput>;

export const deliveryInput = z.object({
  date: localDate,
  lines: z.array(z.object({ lineId: z.string().uuid(), quantity: posInt })).min(1),
}).strict();
export type DeliveryInput = z.infer<typeof deliveryInput>;

export const cancelOrderInput = z.object({ reason: z.string().min(3).max(200), refund: z.boolean() }).strict();

export const quickSaleInput = z.object({
  date: localDate,
  customerId: z.string().uuid().optional(),
  newCustomer: z.object({ name: shortText, phone: z.string().trim().max(30).optional() }).optional(),
  breedId: z.string().uuid(),
  product: z.enum(['BIRD', 'HATCHING_EGG', 'TABLE_EGG']),
  ageBracketId: z.string().uuid().nullable(),
  quantity: posInt.max(100000),
  unitPriceMinor: amountMinor,
  methodId: z.string().uuid(),
  lotId: z.string().uuid().optional(),
}).strict();
export type QuickSaleInput = z.infer<typeof quickSaleInput>;
