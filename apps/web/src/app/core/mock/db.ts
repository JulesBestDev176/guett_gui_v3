import type { Role, SubscriptionKindCode } from '@guettgui/contracts';

/** Base de données simulée du mode démo (même forme que le schéma Prisma). */
export interface Audit {
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  version: number;
}

export interface Row extends Audit {
  id: string;
}

export interface DbUser { id: string; fullName: string; email: string | null; phone: string | null; password: string; language: string | null }
export interface DbMembership extends Row { userId: string; role: Role; status: 'ACTIVE' | 'DISABLED'; lastSeenAt: string | null }
export interface DbInvitation extends Row {
  token: string;
  role: Role;
  expiresAt: string;
  usedAt: string | null;
  usedBy: string | null;
  emailStatus?: 'NOT_REQUESTED' | 'PENDING' | 'SENT' | 'FAILED';
}
export interface DbFarm extends Row {
  name: string; countryCode: string; currencyCode: string; locale: string; timezone: string; defaultLanguage: string;
  settings: {
    eggLotDays: number; hatchingMaxAgeDays: number; expiryWarningDays: number; tableEggMaxAgeDays: number;
    femalesPerMaleTarget: number; femalesPerMaleMax: number; maleOriginPreference: 'PURCHASE' | 'IN_HOUSE' | 'BOTH'; femaleOriginPreference: 'PURCHASE' | 'IN_HOUSE' | 'BOTH'; traySize: number;
    vaccinationPlan?: Array<{ vaccine: string; ageDays: number }>;
  };
}
export interface DbBreed extends Row { name: string; shortCode: string; params: { candlingDay: number; hatchStartDay: number; restHours: number; closeDay: number; turningStopDay: number; maturityDays: number }; notes: string | null; active: boolean }
export interface DbBreederPool extends Row { breedId: string; maleCount: number; femaleCount: number; status: 'ACTIVE' | 'CLOSED' }
export interface DbBreederPoolEvent extends Row { hatchedOn?: string | null; poolId: string; date: string; type: 'PURCHASE' | 'BORN' | 'DEATH' | 'SALE' | 'CULLED'; sex: 'MALE' | 'FEMALE' | 'MIXED'; quantity: number; subGroup: string | null; reason: string | null }
export interface DbEggLot extends Row { code: string; breedId: string; poolId: string | null; startDate: string; endDate: string; lotDays: number }
export interface DbCollection extends Row { date: string; poolId: string; breedId: string; collected: number; damaged: number; fertility: 'FERTILE_EXPECTED' | 'NON_FERTILE'; lotId: string; notes: string | null }
export interface DbEggMovement extends Row { collectionId: string; date: string; type: 'INCUBATION' | 'SALE_HATCHING' | 'SALE_TABLE' | 'HOUSEHOLD' | 'LOSS' | 'EXPIRED' | 'ADJUSTMENT' | 'SOFT_SHELL' | 'CRACKED' | 'SMALL' | 'DIRTY' | 'DEFORMED' | 'GIFT' | 'OTHER'; quantity: number; refId: string | null; reason: string | null }
export interface DbIncubator extends Row { name: string; type: 'AUTOMATIC' | 'MANUAL'; capacity: number; turnsPerDay: number; status: 'ACTIVE' | 'MAINTENANCE' | 'OUT_OF_SERVICE' }
export interface DbTurning extends Row { incubatorId: string; date: string; time: string }
export interface DbBatch extends Row { number: number; incubatorId: string; breedId: string; loadedOn: string; params: DbBreed['params']; status: 'INCUBATING' | 'HATCHING' | 'CLOSED' | 'CANCELLED'; closedOn: string | null; overrideReason: string | null }
export interface DbBatchSource { id: string; batchId: string; collectionId: string; quantity: number; ageDays: number }
export interface DbCandling extends Row { batchId: string; date: string; examined: number; fertile: number; clear: number; dead: number; doubtful: number }
export interface DbRemoval extends Row { batchId: string; date: string; day: number; quantity: number; reason: string; note: string | null; atClose: boolean }
export interface DbHatch extends Row { batchId: string; date: string; alive: number; weak: number; deadAtHatch: number }
export interface DbHousing extends Row { name: string; kind: 'BROODER' | 'GROWER' | 'BREEDERS' | 'ISOLATION'; capacity: number; inMaintenance?: boolean }
export interface DbRearingLot extends Row { code: string; breedId: string; hatchedOn: string; housingId: string | null; sex: 'MIXED' | 'MALE' | 'FEMALE'; goal: 'SALE' | 'RENEWAL' | 'MIXED'; status: 'ACTIVE' | 'CLOSED'; parentId: string | null }
export interface DbLotEvent extends Row { lotId: string; date: string; type: 'TRANSFER_IN' | 'DEATH' | 'SALE' | 'CULL' | 'SPLIT_OUT' | 'SPLIT_IN' | 'PROMOTION' | 'MOVE' | 'ADJUSTMENT' | 'VACCINATION'; quantity: number; detail: string | null; batchId: string | null }
export interface DbChannel extends Row { code: string; label: string; active: boolean }
export interface DbPaymentMethod extends Row { code: string; label: string; requiresReference: boolean; active: boolean }
export interface DbCustomer extends Row { name: string; phone: string | null; zone: string | null; channelId: string | null; notes: string | null; anonymized: boolean }
export interface DbBracket { id: string; code: string; label: string; minDays: number; maxDays: number | null }
export interface DbPrice extends Row { breedId: string | null; product: 'BIRD' | 'HATCHING_EGG' | 'TABLE_EGG'; ageBracketId: string | null; sex: 'MIXED' | 'MALE' | 'FEMALE'; unitPriceMinor: number; validFrom: string; validTo: string | null }
export interface DbOrder extends Row { code: string; customerId: string; status: 'DRAFT' | 'RESERVED' | 'CONFIRMED' | 'PARTIALLY_DELIVERED' | 'DELIVERED' | 'CANCELLED'; wantedOn: string; notes: string | null; quickSale: boolean; cancelReason: string | null }
export interface DbOrderLine { id: string; orderId: string; breedId: string; product: 'BIRD' | 'HATCHING_EGG' | 'TABLE_EGG'; ageBracketId: string | null; sex: 'MIXED' | 'MALE' | 'FEMALE'; quantity: number; unitPriceMinor: number; reservedKind: 'LOT' | 'BATCH' | 'EGGS' | 'WAITLIST' | null; reservedRef: string | null }
export interface DbDelivery extends Row { orderId: string; date: string; lines: Array<{ lineId: string; quantity: number; lotId: string | null }> }
export interface DbPayment extends Row { customerId: string; orderId: string | null; date: string; amountMinor: number; methodId: string; reference: string | null; cancelledAt: string | null }
export interface DbExpense extends Row { funding?: 'CASH' | 'PERSONAL'; date: string; category: string; amountMinor: number; description: string | null; supplierName: string | null; paidBy: string | null; status: 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'CANCELLED'; recurringId: string | null; allocationKind: 'GENERAL' | 'BREED' | 'LOT' | 'INCUBATOR'; allocationRef: string | null; stockItemId: string | null }
export interface DbRecurring extends Row { label: string; category: string; amountMinor: number; dayOfMonth: number; active: boolean }
export interface DbStockItem extends Row { name: string; kind: 'FEED' | 'VITAMIN' | 'MEDICINE' | 'VACCINE' | 'LITTER' | 'OTHER'; unit: 'KG' | 'G' | 'L' | 'ML' | 'UNIT' | 'DOSE' | 'BAG' }
export interface DbStockUnit extends Row { itemId: string; addedOn: string; startedOn: string | null; closedOn: string | null; qty: number | null; remainingQty: number | null }
export interface DbEpisode extends Row { targetKind: 'LOT' | 'BREEDER_POOL'; targetRef: string; startedOn: string; endedOn: string | null; symptoms: string[]; suspicion: string | null; diagnosis: string | null; note: string | null }
export interface DbTreatment extends Row { episodeId: string; date: string; productName: string; dose: string; adviceSource: 'VETERINARIAN' | 'PACKAGE_LEAFLET' | 'VALIDATED_PROTOCOL' | 'INTERNAL_EXPERIENCE' | 'OTHER'; durationDays: number | null; withdrawalDays: number | null }
export interface DbVaccination extends Row { lotId: string; vaccine: string; dueOn: string; doneOn: string | null; doneBy: string | null }
export interface DbAlertState { id: string; status: 'DONE' | 'SNOOZED' | 'DISMISSED'; until: string | null }
export interface DbAudit { id: string; at: string; actorId: string; entityType: string; entityId: string; action: 'CREATE' | 'UPDATE' | 'DELETE' | 'ACTION'; summary: string; reason: string | null; changes: Array<{ field: string; before: unknown; after: unknown }>; route: string | null }
export interface DbIdem { key: string; status: number; body: unknown; at: string }

export interface Db {
  schema: number;
  users: DbUser[];
  farm: DbFarm;
  memberships: DbMembership[];
  invitations: DbInvitation[];
  breeds: DbBreed[];
  breederPools: DbBreederPool[];
  breederPoolEvents: DbBreederPoolEvent[];
  eggLots: DbEggLot[];
  collections: DbCollection[];
  eggMovements: DbEggMovement[];
  incubators: DbIncubator[];
  turnings: DbTurning[];
  batches: DbBatch[];
  batchSources: DbBatchSource[];
  candlings: DbCandling[];
  removals: DbRemoval[];
  hatches: DbHatch[];
  housings: DbHousing[];
  rearingLots: DbRearingLot[];
  lotEvents: DbLotEvent[];
  channels: DbChannel[];
  paymentMethods: DbPaymentMethod[];
  customers: DbCustomer[];
  brackets: DbBracket[];
  prices: DbPrice[];
  orders: DbOrder[];
  orderLines: DbOrderLine[];
  deliveries: DbDelivery[];
  payments: DbPayment[];
  expenses: DbExpense[];
  cashContributions?: Array<{ id: string; memberId: string; amountMinor: number; date: string; createdAt: string; historical?: boolean; note?: string }>;
  cashOpening?: { amountMinor: number; date: string; recordedAt: string };
  recurring: DbRecurring[];
  stockItems: DbStockItem[];
  stockUnits: DbStockUnit[];
  episodes: DbEpisode[];
  treatments: DbTreatment[];
  vaccinations: DbVaccination[];
  alertStates: DbAlertState[];
  audit: DbAudit[];
  idempotency: DbIdem[];
  /** Absent : élevage de démonstration, offert. Présent : pour essayer un abonnement et sa fin. */
  subscription?: { kind: SubscriptionKindCode; endsOn: string | null; suspended: boolean; seats: number | null };
  seq: Record<string, number>;
}

export const DB_SCHEMA = 11;
const KEY = 'gg.demo.db';

export function loadDb(): Db | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const db = JSON.parse(raw) as Db;
    if (db.schema !== DB_SCHEMA) return null;
    if (ensureBreedPools(db)) saveDb(db);
    return db;
  } catch {
    return null;
  }
}

export function ensureBreedPools(db: Db): boolean {
  const existing = new Set(db.breederPools.map((pool) => pool.breedId));
  let changed = false;
  for (const breed of db.breeds) {
    if (existing.has(breed.id)) continue;
    db.breederPools.push({
      id: newId(), breedId: breed.id, maleCount: 0, femaleCount: 0, status: 'ACTIVE',
      createdAt: breed.createdAt, createdBy: breed.createdBy,
      updatedAt: breed.updatedAt, updatedBy: breed.updatedBy, version: 1,
    });
    existing.add(breed.id);
    changed = true;
  }
  return changed;
}

export function saveDb(db: Db): void {
  try {
    ensureBreedPools(db);
    db.idempotency = db.idempotency.slice(-300);
    db.audit = db.audit.slice(-2000);
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* quota : le mode démo continue en mémoire */
  }
}

export function clearDb(): void {
  localStorage.removeItem(KEY);
}

let counter = 0;
/** Identifiant de type UUID v7 (ordre temporel). */
export function newId(): string {
  const t = Date.now().toString(16).padStart(12, '0');
  counter = (counter + 1) & 0xfff;
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${t.slice(0, 8)}-${t.slice(8, 12)}-7${counter.toString(16).padStart(3, '0')}-${(8 + (parseInt(rand[0] ?? '0', 16) & 3)).toString(16)}${rand.slice(1, 4)}-${rand.slice(4, 16)}`;
}
