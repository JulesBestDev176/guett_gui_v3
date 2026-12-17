import { z } from 'zod';
import { amountMinor, localDate, nonNegInt, note, posInt, shortText, uuid, type ActorRef, type WithMeta } from './common';

export const EXPENSE_CATEGORIES = ['FEED', 'VITAMINS', 'MEDICINE', 'VACCINES', 'VET', 'EQUIPMENT', 'ELECTRICITY', 'WATER', 'TRANSPORT', 'LABOUR', 'BREEDERS', 'OTHER'] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const expenseFunding = z.enum(['CASH', 'PERSONAL']);
export type ExpenseFunding = z.infer<typeof expenseFunding>;
export const cashOpeningInput = z.object({ amountMinor: z.number().int().min(0).max(2147483647) }).strict();
export type CashOpeningInput = z.infer<typeof cashOpeningInput>;

export const cashContributionInput = z.object({
  memberId: uuid,
  date: localDate,
  amountMinor: z.number().int().positive().max(2147483647),
  note,
}).strict();
export type CashContributionInput = z.infer<typeof cashContributionInput>;

export interface CashMovement {
  id: string;
  date: string;
  recordedAt: string;
  label: string;
  amountMinor: number;
}

export interface CashSummary {
  opening: { amountMinor: number; date: string; recordedAt: string } | null;
  balanceMinor: number | null;
  personalSpentMinor: number;
  contributedMinor: number;
  movements: Array<CashMovement & { balanceMinor: number }>;
}

export function cashMovementPage(cash: CashSummary, offset: number, size: number) {
  return {
    ...cash,
    movements: cash.movements.slice(offset, offset + size),
    hasNext: cash.movements.length > offset + size,
  };
}

export function cashSummary(opening: CashSummary['opening'], movements: CashMovement[], personalSpentMinor: number, contributedMinor = 0): CashSummary {
  if (!opening) return { opening, balanceMinor: null, personalSpentMinor, contributedMinor, movements: [] };
  let balanceMinor = opening.amountMinor;
  const rows = [...movements].sort((a, b) => a.date.localeCompare(b.date)
    || a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id)).map((entry) => {
    balanceMinor += entry.amountMinor;
    return { ...entry, balanceMinor };
  });
  return { opening, balanceMinor, personalSpentMinor, contributedMinor, movements: rows.reverse() };
}

export interface Expense extends WithMeta {
  id: string;
  date: string;
  category: ExpenseCategory;
  amountMinor: number;
  description: string | null;
  supplierName: string | null;
  paidBy: ActorRef | null;
  status: 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'CANCELLED';
  recurringId: string | null;
  allocation: { kind: 'GENERAL' | 'BREED' | 'LOT' | 'INCUBATOR'; ref: string | null };
  addToStock: boolean;
  funding?: ExpenseFunding | null;
}

export const stockItemInput = z.object({
  name: shortText,
  kind: z.enum(['FEED', 'VITAMIN', 'MEDICINE', 'VACCINE', 'LITTER', 'OTHER']),
  unit: z.enum(['KG', 'G', 'L', 'ML', 'UNIT', 'DOSE', 'BAG']),
  threshold: z.number().min(0).max(999999999.999).optional(),
}).strict();

export const EXPENSE_STOCK_KINDS = { FEED: 'FEED', VITAMINS: 'VITAMIN', MEDICINE: 'MEDICINE', VACCINES: 'VACCINE' } as const satisfies Partial<Record<ExpenseCategory, string>>;
export const stockQuantity = z.number().positive().max(999999999.999)
  .refine((value) => Number(value.toFixed(3)) === value, 'Trois décimales au maximum');

export const expenseInput = z.object({
  date: localDate,
  category: z.enum(EXPENSE_CATEGORIES),
  amountMinor: z.number().int().min(1).max(2147483647),
  description: note,
  supplierName: z.string().max(120).optional(),
  paidById: z.string().uuid().optional(),
  funding: expenseFunding.optional(),
  allocation: z.object({ kind: z.enum(['GENERAL', 'BREED', 'LOT', 'INCUBATOR']), ref: z.string().uuid().nullable() }).default({ kind: 'GENERAL', ref: null }),
  stock: z.union([
    z.object({ stockItemId: z.string().uuid(), quantity: stockQuantity }).strict(),
    z.object({ newItem: stockItemInput, quantity: stockQuantity }).strict(),
  ]).optional(),
}).strict().refine((expense) => expense.funding !== 'PERSONAL' || !!expense.paidById, {
  path: ['paidById'], message: 'Choisissez l’associé qui a payé avec ses fonds personnels',
});
export type ExpenseInput = z.infer<typeof expenseInput>;

export interface RecurringExpense extends WithMeta {
  id: string;
  label: string;
  category: ExpenseCategory;
  amountMinor: number;
  dayOfMonth: number;
  active: boolean;
}

export const recurringExpenseInput = z.object({
  label: shortText,
  category: z.enum(EXPENSE_CATEGORIES),
  amountMinor: z.number().int().min(1),
  dayOfMonth: z.number().int().min(1).max(28),
}).strict();

export interface MoneySummary {
  month: string;
  receivedMinor: number;
  spentMinor: number;
  balanceMinor: number;
  pendingRecurring: Expense[];
  receivables: Array<{ customerId: string; name: string; amountMinor: number }>;
  byCategory: Array<{ category: ExpenseCategory; amountMinor: number }>;
  byMember: Array<{ member: ActorRef; receivedMinor: number; paidMinor: number }>;
}

export const CONTINUOUS_UNITS = ['KG', 'G', 'L', 'ML'] as const;
export type ContinuousUnit = (typeof CONTINUOUS_UNITS)[number];

/**
 * Une unite individuelle.
 * PENDING  : addedOn set, startedOn null, closedOn null  (en reserve, discret uniquement)
 * OPEN     : startedOn set, closedOn null                (en cours d'utilisation)
 * CLOSED   : closedOn set                               (termine)
 * Pour les unites continues (KG/G/L/ML) il n'y a pas d'etat PENDING :
 *   startedOn = addedOn au moment de la creation.
 */
export interface StockUnit {
  id: string;
  status: 'PENDING' | 'OPEN' | 'CLOSED';
  addedOn: string;
  startedOn: string | null;
  closedOn: string | null;
  qty: number | null;
  remainingQty: number | null;
  consumed: number | null;
  durationDays: number | null;
  by: ActorRef;
}

export interface StockItem extends WithMeta {
  id: string;
  name: string;
  kind: 'FEED' | 'VITAMIN' | 'MEDICINE' | 'VACCINE' | 'LITTER' | 'OTHER';
  unit: 'KG' | 'G' | 'L' | 'ML' | 'UNIT' | 'DOSE' | 'BAG';
  pendingCount: number;
  openCount: number;
  openQty: number | null;
  units: StockUnit[];
}

/** Ajouter en stock. count pour discret (en reserve), qty pour continu (ouvert immediatement). */
export const addUnitsInput = z.object({
  date: localDate,
  count: posInt.optional(),
  qty: z.number().positive().optional(),
});

/** Ouvrir la prochaine unite en reserve (discret uniquement, 1 a la fois). */
export const startUnitInput = z.object({ date: localDate });

/** Fermer l'unite en cours. remainingQty pour continu seulement. */
export const closeUnitInput = z.object({
  date: localDate,
  remainingQty: z.number().min(0).optional(),
});

/** Conserve pour compatibilite avec les depenses qui enregistrent un achat. */
export const stockMovementInput = z.object({
  date: localDate,
  type: z.enum(['PURCHASE', 'CONSUMPTION', 'LOSS', 'ADJUSTMENT']),
  quantity: z.number().int().refine((v) => v !== 0),
  costMinor: amountMinor.optional(),
  target: z.object({ kind: z.enum(['GENERAL', 'LOT', 'GROUP']), ref: z.string().uuid().nullable() }).optional(),
  note,
}).strict();
