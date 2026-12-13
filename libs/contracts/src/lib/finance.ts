import { z } from 'zod';
import { amountMinor, localDate, nonNegInt, note, posInt, shortText, type ActorRef, type WithMeta } from './common';

export const EXPENSE_CATEGORIES = ['FEED', 'VITAMINS', 'MEDICINE', 'VACCINES', 'VET', 'EQUIPMENT', 'ELECTRICITY', 'WATER', 'TRANSPORT', 'LABOUR', 'BREEDERS', 'OTHER'] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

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
}

export const expenseInput = z.object({
  date: localDate,
  category: z.enum(EXPENSE_CATEGORIES),
  amountMinor: z.number().int().min(1),
  description: note,
  supplierName: z.string().max(120).optional(),
  paidById: z.string().uuid().optional(),
  allocation: z.object({ kind: z.enum(['GENERAL', 'BREED', 'LOT', 'INCUBATOR']), ref: z.string().uuid().nullable() }).default({ kind: 'GENERAL', ref: null }),
  stock: z.object({ stockItemId: z.string().uuid(), quantity: posInt }).optional(),
}).strict();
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

export interface StockItem extends WithMeta {
  id: string;
  name: string;
  kind: 'FEED' | 'VITAMIN' | 'MEDICINE' | 'VACCINE' | 'LITTER' | 'OTHER';
  unit: 'KG' | 'G' | 'L' | 'ML' | 'UNIT' | 'DOSE' | 'BAG';
  quantity: number;
  threshold: number;
  dailyUse: number | null;
  daysLeft: number | null;
  low: boolean;
}

export const stockItemInput = z.object({
  name: shortText,
  kind: z.enum(['FEED', 'VITAMIN', 'MEDICINE', 'VACCINE', 'LITTER', 'OTHER']),
  unit: z.enum(['KG', 'G', 'L', 'ML', 'UNIT', 'DOSE', 'BAG']),
  threshold: nonNegInt,
}).strict();

export const stockMovementInput = z.object({
  date: localDate,
  type: z.enum(['PURCHASE', 'CONSUMPTION', 'LOSS', 'ADJUSTMENT']),
  quantity: z.number().int().refine((v) => v !== 0),
  costMinor: amountMinor.optional(),
  target: z.object({ kind: z.enum(['GENERAL', 'LOT', 'GROUP']), ref: z.string().uuid().nullable() }).optional(),
  note,
}).strict();
