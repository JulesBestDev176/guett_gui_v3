"""Génère apps/api/prisma/schema.prisma depuis une spécification compacte.

Conventions appliquées automatiquement (C-B-1, C-B-2) :
- modèles PascalCase singulier, tables snake_case pluriel (@@map), colonnes snake_case (@map) ;
- tables métier : id uuid, farm_id (+ relation Farm), created_at/by, updated_at/by, version ;
- un index composite commençant par farm_id pour chaque clé étrangère.
Les CHECK (>= 0) sont écrits dans la migration SQL (tools/prisma/checks.sql).
Lancer : python tools/prisma/gen-schema.py
"""
import re
from collections import defaultdict

ENUMS = {
    'Role': 'ADMIN MANAGER VIEWER',
    'UserStatus': 'ACTIVE LOCKED DISABLED',
    'MembershipStatus': 'ACTIVE DISABLED',
    'GroupStatus': 'PREPARING ACTIVE SUSPENDED CLOSED',
    'Sex': 'MALE FEMALE',
    'LotSex': 'MIXED MALE FEMALE',
    'AnimalStatus': 'GROWING ACTIVE_BREEDER RESTING ISOLATED SICK SOLD DEAD CULLED',
    'AnimalOrigin': 'PURCHASED BORN_ON_FARM INITIAL_IMPORT',
    'Fertility': 'FERTILE_EXPECTED NON_FERTILE',
    'EggMovementType': 'INCUBATION SALE_HATCHING SALE_TABLE HOUSEHOLD LOSS EXPIRED ADJUSTMENT',
    'IncubatorType': 'AUTOMATIC MANUAL',
    'IncubatorStatus': 'ACTIVE MAINTENANCE OUT_OF_SERVICE',
    'BatchStatus': 'INCUBATING HATCHING CLOSED CANCELLED',
    'HousingKind': 'BROODER GROWER BREEDERS ISOLATION',
    'LotGoal': 'SALE RENEWAL MIXED',
    'LotStatus': 'ACTIVE CLOSED',
    'LotEventType': 'TRANSFER_IN DEATH SALE CULL SPLIT_OUT SPLIT_IN PROMOTION MOVE ADJUSTMENT VACCINATION',
    'Product': 'BIRD HATCHING_EGG TABLE_EGG',
    'OrderStatus': 'DRAFT RESERVED CONFIRMED PARTIALLY_DELIVERED DELIVERED CANCELLED',
    'ReservationKind': 'LOT BATCH EGGS WAITLIST',
    'ExpenseStatus': 'PENDING_CONFIRMATION CONFIRMED CANCELLED',
    'AllocationKind': 'GENERAL BREED LOT INCUBATOR',
    'StockKind': 'FEED VITAMIN MEDICINE VACCINE LITTER OTHER',
    'StockUnit': 'KG G L ML UNIT DOSE BAG',
    'StockMovementType': 'PURCHASE CONSUMPTION LOSS ADJUSTMENT',
    'EpisodeTarget': 'LOT ANIMAL GROUP',
    'AdviceSource': 'VETERINARIAN PACKAGE_LEAFLET VALIDATED_PROTOCOL INTERNAL_EXPERIENCE OTHER',
    'AuditAction': 'CREATE UPDATE DELETE ACTION',
    'AlertStatus': 'DONE SNOOZED DISMISSED',
    'EmailOutboxKind': 'INVITATION PASSWORD_RESET_REQUEST PASSWORD_RESET',
    'EmailOutboxStatus': 'PENDING PROCESSING SENT FAILED COMPLETED',
}

# (Modèle, table, mode, champs, extras)
# mode : 'farm' = table métier complète ; 'farm-light' = farm_id sans colonnes d'auteurs ; 'plain' = référence/identité.
# champ : 'nom:type[?][=défaut][!unique][>Modèle]'  types : uuid str int bool date ts json dec <Enum>
M = [
 ('User','users','plain','fullName:str email:str?!unique phone:str?!unique passwordHash:str language:str? status:UserStatus=ACTIVE lastLoginAt:ts? failedLogins:int=0 lockedUntil:ts? createdAt:ts=now updatedAt:ts=updated',[]),
 ('RefreshToken','refresh_tokens','plain','userId:uuid>User familyId:uuid tokenHash:str!unique deviceLabel:str? expiresAt:ts revokedAt:ts? replacedBy:uuid? createdAt:ts=now',['@@index([userId])','@@index([familyId])']),
 ('PasswordReset','password_resets','plain','userId:uuid>User tokenHash:str!unique expiresAt:ts usedAt:ts? createdAt:ts=now',[]),
 ('Currency','currencies','pk:code','code:str minorUnits:int displaySymbol:str',[]),
 ('CountryProfile','country_profiles','pk:countryCode','countryCode:str name:str defaultCurrency:str defaultLocale:str defaultTimezone:str defaultLanguage:str paymentMethods:json phoneExample:str traySize:int',[]),
 ('Farm','farms','root','name:str countryCode:str currencyCode:str locale:str timezone:str defaultLanguage:str settings:json isDemo:bool=false',[]),
 ('Membership','memberships','farm','userId:uuid>User role:Role status:MembershipStatus=ACTIVE lastSeenAt:ts?',['@@unique([farmId, userId])']),
 ('Invitation','invitations','farm','tokenHash:str!unique role:Role expiresAt:ts usedAt:ts? usedBy:uuid?',[]),
 ('EmailOutbox','email_outbox','plain','kind:EmailOutboxKind invitationId:uuid?>Invitation encryptedPayload:str? payloadIv:str? payloadAuthTag:str? status:EmailOutboxStatus=PENDING attempts:int=0 nextAttemptAt:ts=now lockedUntil:ts? sentAt:ts? lastError:str? createdAt:ts=now updatedAt:ts=updated',['@@index([invitationId])','@@index([status, nextAttemptAt])','@@index([status, lockedUntil])']),
 ('FarmSequence','farm_sequences','pk:farmId,key','farmId:uuid key:str value:int',[]),
 ('AuditLog','audit_logs','farm-light','actorId:uuid? entityType:str entityId:uuid action:AuditAction summary:str reason:str? changes:json route:str? requestId:str? at:ts=now',['@@index([farmId, entityType, entityId])','@@index([farmId, at])']),
 ('IdempotencyKey','idempotency_keys','pk:userId,key','userId:uuid key:str farmId:uuid? requestHash:str statusCode:int response:json? createdAt:ts=now',['@@index([createdAt])']),
 ('AlertState','alert_states','pk:farmId,alertKey','farmId:uuid alertKey:str status:AlertStatus until:date? handledBy:uuid? handledAt:ts=now',[]),
 ('CustomerChannel','customer_channels','farm','code:str label:str active:bool=true',['@@unique([farmId, code])']),
 ('PaymentMethod','payment_methods','farm','code:str label:str requiresReference:bool=false active:bool=true sort:int=0',['@@unique([farmId, code])']),
 ('AgeBracket','age_brackets','farm','code:str label:str minDays:int maxDays:int? sort:int=0',['@@unique([farmId, code])']),
 ('Breed','breeds','farm','name:str shortCode:str params:json notes:str? active:bool=true',['@@unique([farmId, shortCode])']),
 ('Housing','housings','farm','name:str kind:HousingKind capacity:int active:bool=true',[]),
 ('BreedingGroup','breeding_groups','farm','code:str name:str breedId:uuid>Breed status:GroupStatus=ACTIVE isDemo:bool=false',['@@unique([farmId, code])']),
 ('RearingLot','rearing_lots','farm','code:str breedId:uuid>Breed hatchedOn:date housingId:uuid?>Housing sex:LotSex=MIXED goal:LotGoal=SALE status:LotStatus=ACTIVE parentId:uuid?>RearingLot initialCount:int currentCount:int isDemo:bool=false',['@@unique([farmId, code])']),
 ('Animal','animals','farm','tag:str sex:Sex breedId:uuid>Breed status:AnimalStatus origin:AnimalOrigin generation:int=0 hatchedOn:date? acquiredOn:date? supplierName:str? lotId:uuid?>RearingLot notes:str? isDemo:bool=false',['@@unique([farmId, tag])']),
 ('AnimalEvent','animal_events','farm','animalId:uuid>Animal type:str date:date reason:str?',[]),
 ('BreederAssignment','breeder_assignments','farm','animalId:uuid>Animal groupId:uuid>BreedingGroup startDate:date endDate:date? inbreedingAck:bool=false',[]),
 ('EggLot','egg_lots','farm','code:str breedId:uuid>Breed groupId:uuid?>BreedingGroup startDate:date endDate:date lotDays:int',['@@unique([farmId, code])']),
 ('EggCollection','egg_collections','farm','collectedOn:date groupId:uuid>BreedingGroup breedId:uuid>Breed eggLotId:uuid>EggLot collected:int damaged:int=0 available:int fertility:Fertility notes:str? isDemo:bool=false',['@@unique([farmId, groupId, collectedOn])','@@index([farmId, breedId, collectedOn])']),
 ('EggMovement','egg_movements','farm','collectionId:uuid>EggCollection date:date type:EggMovementType quantity:int refId:uuid? reason:str?',[]),
 ('Incubator','incubators','farm','name:str type:IncubatorType capacity:int turnsPerDay:int=0 status:IncubatorStatus=ACTIVE present:int=0',[]),
 ('TurningCheck','turning_checks','farm','incubatorId:uuid>Incubator date:date slot:str',['@@unique([incubatorId, date, slot])']),
 ('IncubationBatch','incubation_batches','farm','number:int incubatorId:uuid>Incubator breedId:uuid>Breed loadedOn:date params:json quantity:int present:int status:BatchStatus=INCUBATING closedOn:date? overrideReason:str? isDemo:bool=false',['@@unique([farmId, number])']),
 ('BatchSource','batch_sources','farm-light','batchId:uuid>IncubationBatch collectionId:uuid>EggCollection quantity:int ageDays:int',[]),
 ('Candling','candlings','farm','batchId:uuid>IncubationBatch date:date examined:int fertile:int clear:int dead:int doubtful:int',[]),
 ('EggRemoval','egg_removals','farm','batchId:uuid>IncubationBatch date:date day:int quantity:int reason:str note:str? atClose:bool=false',[]),
 ('HatchRecord','hatch_records','farm','batchId:uuid>IncubationBatch date:date alive:int weak:int deadAtHatch:int',[]),
 ('LotEvent','lot_events','farm','lotId:uuid>RearingLot date:date type:LotEventType quantity:int detail:str? batchId:uuid?>IncubationBatch',[]),
 ('Weighing','weighings','farm','lotId:uuid>RearingLot date:date sampleSize:int totalGrams:int',[]),
 ('Customer','customers','farm','name:str phone:str? zone:str? channelId:uuid?>CustomerChannel notes:str? anonymized:bool=false isDemo:bool=false',[]),
 ('PriceListItem','price_list_items','farm','breedId:uuid?>Breed product:Product ageBracketId:uuid?>AgeBracket sex:LotSex=MIXED unitPriceMinor:int validFrom:date validTo:date?',[]),
 ('Order','orders','farm','code:str customerId:uuid>Customer status:OrderStatus wantedOn:date notes:str? quickSale:bool=false cancelReason:str? isDemo:bool=false',['@@unique([farmId, code])']),
 ('OrderLine','order_lines','farm-light','orderId:uuid>Order breedId:uuid>Breed product:Product ageBracketId:uuid?>AgeBracket sex:LotSex=MIXED quantity:int unitPriceMinor:int reservedKind:ReservationKind? reservedRef:uuid?',[]),
 ('Delivery','deliveries','farm','orderId:uuid>Order date:date',[]),
 ('DeliveryLine','delivery_lines','farm-light','deliveryId:uuid>Delivery orderLineId:uuid>OrderLine quantity:int lotId:uuid?>RearingLot',[]),
 ('Payment','payments','farm','customerId:uuid>Customer orderId:uuid?>Order date:date amountMinor:int methodId:uuid>PaymentMethod reference:str? cancelledAt:ts? cancelReason:str?',[]),
 ('StockItem','stock_items','farm','name:str kind:StockKind unit:StockUnit threshold:dec quantity:dec=0',[]),
 ('RecurringExpense','recurring_expenses','farm','label:str category:str amountMinor:int dayOfMonth:int active:bool=true',[]),
 ('Expense','expenses','farm','date:date category:str amountMinor:int description:str? supplierName:str? paidBy:uuid? status:ExpenseStatus recurringId:uuid?>RecurringExpense period:str? allocationKind:AllocationKind=GENERAL allocationRef:uuid? stockItemId:uuid?>StockItem cancelReason:str? isDemo:bool=false',['@@unique([farmId, recurringId, period])']),
 ('StockMovement','stock_movements','farm','itemId:uuid>StockItem date:date type:StockMovementType quantity:dec costMinor:int? note:str? expenseId:uuid?>Expense',[]),
 ('HealthEpisode','health_episodes','farm','targetKind:EpisodeTarget targetRef:uuid startedOn:date endedOn:date? symptoms:json suspicion:str? diagnosis:str? note:str?',[]),
 ('Treatment','treatments','farm','episodeId:uuid>HealthEpisode date:date productName:str dose:str adviceSource:AdviceSource durationDays:int? withdrawalDays:int?',[]),
 ('Vaccination','vaccinations','farm','lotId:uuid>RearingLot vaccine:str dueOn:date doneOn:date? doneBy:uuid?',[]),
]

def snake(s):
    return re.sub(r'(?<!^)(?=[A-Z])', '_', s).lower()

TYPES = {'uuid': 'String', 'str': 'String', 'int': 'Int', 'bool': 'Boolean', 'date': 'DateTime', 'ts': 'DateTime', 'json': 'Json', 'dec': 'Decimal'}
NATIVE = {'uuid': '@db.Uuid', 'date': '@db.Date', 'ts': '@db.Timestamptz(3)', 'dec': '@db.Decimal(12, 3)'}

backrefs = defaultdict(list)
out_models = []

def field_line(name, typ, opt, default, unique):
    ptype = TYPES.get(typ, typ)
    attrs = []
    if unique: attrs.append('@unique')
    if default is not None:
        if default == 'now': attrs.append('@default(now())')
        elif default == 'updated': attrs.append('@updatedAt')
        elif typ in ('bool', 'int', 'dec'): attrs.append(f'@default({default})')
        elif typ in TYPES: attrs.append(f'@default("{default}")')
        else: attrs.append(f'@default({default})')
    if typ in NATIVE: attrs.append(NATIVE[typ])
    if snake(name) != name: attrs.append(f'@map("{snake(name)}")')
    return f'  {name:<18} {ptype}{"?" if opt else ""} ' + ' '.join(attrs)

for model, table, mode, spec, extras in M:
    lines, idx = [], []
    pk = None
    if mode.startswith('pk:'):
        pk = mode[3:].split(',')
    else:
        lines.append('  id                 String   @id @default(uuid(7)) @db.Uuid')
    if mode in ('farm', 'farm-light'):
        lines.append('  farmId             String   @map("farm_id") @db.Uuid')
        lines.append('  farm               Farm     @relation(fields: [farmId], references: [id], onDelete: Restrict)')
        backrefs['Farm'].append(f'  {model[0].lower()+model[1:]}s{" " * max(1, 17-len(model))}{model}[]')
    for tok in spec.split():
        name, rest = tok.split(':', 1)
        target = None
        if '>' in rest: rest, target = rest.split('>')
        unique = rest.endswith('!unique')
        rest = rest.replace('!unique', '')
        default = None
        if '=' in rest: rest, default = rest.split('=')
        opt = rest.endswith('?')
        typ = rest.rstrip('?')
        lines.append(field_line(name, typ, opt, default, unique))
        if target:
            rel = f'{model}_{name}'
            rname = name[:-2] if name.endswith('Id') else name + 'Ref'
            lines.append(f'  {rname:<18} {target}{"?" if opt else ""} @relation("{rel}", fields: [{name}], references: [{"id"}], onDelete: Restrict)')
            backrefs[target].append(f'  {(model[0].lower()+model[1:]+"By"+name[0].upper()+name[1:]):<34} {model}[] @relation("{rel}")')
            if mode in ('farm', 'farm-light'): idx.append(f'  @@index([farmId, {name}])')
    if mode in ('farm', 'root'):
        lines += [
            '  createdAt          DateTime @default(now()) @map("created_at") @db.Timestamptz(3)',
            '  createdBy          String?  @map("created_by") @db.Uuid',
            '  updatedAt          DateTime @default(now()) @map("updated_at") @db.Timestamptz(3)',
            '  updatedBy          String?  @map("updated_by") @db.Uuid',
            '  version            Int      @default(1)',
        ]
    if pk: idx.append(f'  @@id([{", ".join(pk)}])')
    if mode in ('farm', 'farm-light') and not any('@@index([farmId' in i for i in idx + extras): idx.append('  @@index([farmId])')
    out_models.append((model, table, lines, idx + ['  ' + e for e in extras]))

parts = ['// Fichier généré par tools/prisma/gen-schema.py — modifier la spécification, pas ce fichier.',
 'generator client {\n  provider     = "prisma-client"\n  output       = "../src/generated/prisma"\n  moduleFormat = "cjs"\n}',
 'datasource db {\n  provider = "postgresql"\n}']
for name, vals in ENUMS.items():
    parts.append(f'enum {name} {{\n' + '\n'.join('  ' + v for v in vals.split()) + '\n}')
for model, table, lines, idx in out_models:
    body = lines + backrefs.get(model, []) + ([''] if idx else []) + idx + [f'  @@map("{table}")']
    parts.append(f'model {model} {{\n' + '\n'.join(body) + '\n}')
open('apps/api/prisma/schema.prisma', 'w', encoding='utf-8').write('\n\n'.join(parts) + '\n')
print('models', len(out_models))
