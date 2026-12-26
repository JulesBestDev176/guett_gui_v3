# Modèle de données (PostgreSQL + Prisma)

## 1. Conventions

| Sujet            | Règle                                                                                                           |
| ---------------- | --------------------------------------------------------------------------------------------------------------- |
| Identifiants     | `id uuid` **v7** (triable dans le temps), générable côté client pour les créations hors ligne ([ADR 0007](../adr/0007-hors-ligne-outbox.md)) |
| Codes lisibles   | `code text` unique par élevage (`L-GOL-2026-012`, `C1-012`, `P-GOL-2026-031`, `CMD-2026-045`), générés serveur via `farm_sequences` |
| Scope            | toutes les tables métier ont `farm_id uuid not null` + index ; filtré automatiquement par une extension Prisma (R-T-1) |
| Audit            | `created_at`, `created_by`, `updated_at`, `updated_by` **sur toutes les tables métier**, remplis automatiquement depuis le contexte (extension Prisma) ; colonnes d'**acteur** explicites pour les actions clés (`loaded_by`, `operator_id`, `transferred_by`, `taken_by`, `delivered_by`, `received_by`, `paid_by_user_id`, `done_by`) ; `version int` pour l'optimistic locking (R-T-5, R-T-10) |
| Race             | toute table de production porte `breed_id` (groupes, collectes, lots d'œufs, chargements, lots d'élevage, animaux, prix) ; aucune race en dur (R-T-11) |
| Suppression      | jamais physique sur le métier : `status = CANCELLED` / `cancelled_at`, `cancel_reason` (R-T-3)                  |
| Dates métier     | `date` (jour local de l'élevage) ; horodatages `timestamptz` UTC                                                |
| Argent           | `integer` en plus petite unité de la devise de l'élevage, colonnes suffixées `_minor` (R-T-6, ADR 0012)          |
| Quantités        | `integer` pour œufs/sujets ; `numeric(12,3)` pour kg/litres                                                     |
| Enums            | enums Prisma (liste dans le [glossaire](../fonctionnel/GLOSSAIRE.md))                                           |
| Paramètres copiés | colonnes `*_snapshot` ou `jsonb` validé par Zod (R-T-9)                                                        |
| Compteurs        | colonnes dénormalisées (`available`, `present`, `current_count`) mises à jour dans la même transaction, **contrôlées par des contraintes `CHECK (>= 0)`** et recalculables depuis les mouvements (tâche de vérification nocturne) |

## 2. Diagramme (cœur production)

```mermaid
erDiagram
  FARM ||--o{ MEMBERSHIP : a
  USER ||--o{ MEMBERSHIP : a
  FARM ||--o{ BREEDING_GROUP : a
  BREEDING_GROUP ||--o{ BREEDER_ASSIGNMENT : compose
  ANIMAL ||--o{ BREEDER_ASSIGNMENT : "affecté"
  ANIMAL }o--o| ANIMAL : "père / mère"
  ANIMAL }o--o| REARING_LOT : "issu de"
  ANIMAL }o--o| SUPPLIER : "acheté à"
  ANIMAL }o--o| LINEAGE : "lignée"
  BREEDING_GROUP ||--o{ EGG_COLLECTION : produit
  EGG_LOT ||--o{ EGG_COLLECTION : "regroupe (N jours)"
  BREED ||--o{ EGG_LOT : race
  BREED ||--o{ INCUBATION_BATCH : race
  BREED ||--o{ REARING_LOT : race
  EGG_COLLECTION ||--o{ EGG_MOVEMENT : sorties
  INCUBATOR ||--o{ INCUBATION_BATCH : reçoit
  INCUBATION_BATCH ||--|{ BATCH_SOURCE : origines
  EGG_COLLECTION ||--o{ BATCH_SOURCE : fournit
  INCUBATION_BATCH ||--o{ CANDLING : mirages
  INCUBATION_BATCH ||--o{ EGG_REMOVAL : retraits
  INCUBATION_BATCH ||--o{ HATCH_RECORD : éclosions
  CHICK_TRANSFER ||--|{ CHICK_TRANSFER_LINE : lignes
  INCUBATION_BATCH ||--o{ CHICK_TRANSFER_LINE : sort
  CHICK_TRANSFER }o--|| REARING_LOT : "crée/complète"
  REARING_LOT ||--o{ REARING_LOT_ORIGIN : origines
  REARING_LOT ||--o{ LOT_EVENT : événements
  REARING_LOT }o--|| HOUSING : "logé dans"
  CUSTOMER ||--o{ ORDER : passe
  ORDER ||--|{ ORDER_LINE : contient
  ORDER_LINE ||--o{ RESERVATION : réserve
  RESERVATION }o--o| REARING_LOT : sur
  RESERVATION }o--o| INCUBATION_BATCH : "sur (prévu)"
  ORDER ||--o{ DELIVERY : livraisons
  DELIVERY ||--|{ DELIVERY_LINE : lignes
  DELIVERY_LINE }o--|| REARING_LOT : "sort de"
  CUSTOMER ||--o{ PAYMENT : paie
```

## 3. Tables par module

### identity / farm

| Table              | Colonnes principales                                                                                                  | Contraintes |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- | ----------- |
| `users`            | id, full_name, email?, phone? (E.164), password_hash, language?, totp_secret_enc?, status, last_login_at             | unique(email), unique(phone), au moins un des deux |
| `refresh_tokens`   | id, user_id, family_id, token_hash, device_label, expires_at, revoked_at, replaced_by                                 | index(user_id) |
| `password_resets`  | id, user_id, token_hash, expires_at, used_at                                                                          | |
| `farms`            | id, name, country_code, currency_code, locale, timezone, default_language, unit_system, tray_size, tax_mode, tax_rate?, legal_info jsonb, logo_file_id?, location?, created_by | devise figée dès la première donnée financière |
| `country_profiles` | country_code (pk), default_currency, default_locale, default_timezone, default_language, payment_methods jsonb, unit_system, tray_size, phone_example | table de référence semée (pas de `farm_id`) |
| `currencies`       | code (pk, ISO 4217), minor_units, display_symbol (`FCFA`, `€`)                                                        | référence |
| `payment_methods`  | id, farm_id, code, label, requires_reference bool, active, sort                                                        | semé depuis le profil pays |
| `farm_settings`    | farm_id (pk), egg_lot_days=7, max_egg_storage_days=7, egg_warning_days=5, table_egg_max_days=21, male_female_ratio=4, ratio_tolerance, male_origin_pref=PURCHASE, female_origin_pref=IN_HOUSE, hatching_eggs_priority=INCUBATOR, forecast_defaults jsonb, notification_hour, … | une ligne par élevage ; changements journalisés ; `egg_lot_days` entre 1 et 31 |
| `memberships`      | id, farm_id, user_id, role, status, joined_at, invited_by                                                             | unique(farm_id, user_id) |
| `invitations`      | id, farm_id, role, token_hash, expires_at, used_at, used_by, created_by                                               | |
| `farm_sequences`   | farm_id, key (`EGG_LOT_2026`, `BATCH_C1`, `LOT_2026`, `ORDER_2026`), value                                            | pk(farm_id, key) ; incrément `UPDATE … RETURNING` |
| `audit_logs`       | id, farm_id, user_id, action, entity_type, entity_id, before jsonb, after jsonb, reason, request_id, at               | index(farm_id, entity_type, entity_id), index(farm_id, at) ; append-only |
| `idempotency_keys` | farm_id, user_id, key, request_hash, status_code, response jsonb, created_at                                          | pk(farm_id, user_id, key) ; purge > 30 j |

### referential

| Table                   | Colonnes principales                                                                                       |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| `breeds`                | id, farm_id, name, short_code (unique, 2–4 lettres), candling_day, second_candling_day?, turning_stop_day?, hatch_day, rest_hours, close_day, max_egg_storage_days? (sinon élevage), female_maturity_days?, male_usage_months?, daily_feed_g_by_bracket jsonb?, notes, source, status — **aucune ligne créée par défaut** |
| `lineages`              | id, farm_id, name, supplier_id?, description                                                               |
| `withdrawal_reasons`    | id, farm_id, label, category (enum), default_day?, active, sort                                            |
| `egg_defect_types`      | id, farm_id, label (cassé, fêlé, sale, déformé, coquille molle, autre), active                             |
| `death_causes`          | id, farm_id, label, active                                                                                 |
| `symptoms`              | id, farm_id, label, severe bool (déclenche R-S-5), active                                                  |
| `age_brackets`          | id, farm_id, code, label, min_days, max_days?, sort                                                        |
| `expense_categories`    | id, farm_id, label, stockable bool, active                                                                 |
| `customer_channels`     | id, farm_id, label (WhatsApp, Facebook, Instagram, TikTok, Quartier/voisinage, Appel direct, Bouche-à-oreille, Client connu, Autre), active |
| `vaccination_protocols` | id, farm_id, name, active ; `vaccination_protocol_steps`(protocol_id, age_days, product_id?, disease, route, notes) |

### flock

| Table                  | Colonnes principales                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `suppliers`            | id, farm_id, name, kind (BREEDER, FEED, PHARMACY, EQUIPMENT, OTHER), phone, zone, notes                                   |
| `housings`             | id, farm_id, name, kind (BROODER, GROWER, BREEDER_PEN, ISOLATION), capacity?, status                                      |
| `animals`              | id, farm_id, code (bague), name?, sex, breed_id, lineage_id?, origin, generation, birth_date?, birth_date_estimated bool, acquired_on?, supplier_id?, purchase_price?, sire_id?, dam_id?, source_rearing_lot_id?, status, status_changed_on, photo_file_id?, notes, version |
| `animal_events`        | id, farm_id, animal_id, type, date, data jsonb, reason, created_by                                                       |
| `breeding_groups`      | id, farm_id, code, name?, housing_id?, breed_id, status, formed_on, version                                               |
| `breeder_assignments`  | id, farm_id, group_id, animal_id, role (MALE/FEMALE), start_date, end_date?, inbreeding_ack jsonb? (décision R-C-7)     |
| `rearing_lots`         | id, farm_id, code, breed_id (une seule race, R-L-2), hatch_date, initial_count, current_count, housing_id, purpose, sex, parent_lot_id?, mixed_origins bool, status, version |
| `rearing_lot_origins`  | rearing_lot_id, batch_id, egg_lot_id, quantity                                                                          |
| `lot_events`           | id, farm_id, rearing_lot_id, type, date, quantity (signée), reason, death_cause_id?, cause_confirmed?, episode_id?, delivery_line_id?, animal_id?, target_lot_id?, created_by |
| `weighings`            | id, farm_id, rearing_lot_id? / animal_id?, date, count_weighed, total_weight_g, min_g?, max_g?, method                  |

Contrainte : `animal_id` affecté au plus à un groupe à la fois → contrainte d'exclusion PostgreSQL `EXCLUDE USING gist (animal_id WITH =, daterange(start_date, end_date, '[]') WITH &&)` (R-C-4).

### hatchery

| Table                 | Colonnes principales                                                                                              | Contraintes |
| --------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------- |
| `egg_lots`            | id, farm_id, code, breed_id, group_id?, start_date, end_date, lot_days (copié), status                          | pas de chevauchement de périodes pour (breed_id, group_id) (contrainte d'exclusion) |
| `egg_collections`     | id, farm_id, egg_lot_id, breed_id, group_id, collected_on, fertility (`FERTILE_EXPECTED`/`NON_FERTILE`, calculée R-P-10), collected, defects jsonb `{typeId: n}`, defects_total, hatchable, available, notes, created_by, version | `hatchable = collected − defects_total ≥ 0` ; `0 ≤ available ≤ hatchable` |
| `egg_movements`       | id, farm_id, collection_id, type, quantity, date, reason, batch_id?, delivery_line_id?, created_by               | quantity > 0 |
| `incubators`          | id, farm_id, code, name, type (`AUTOMATIC`/`MANUAL`), capacity, turns_per_day? (manuelle), model?, acquired_on?, is_hatcher bool, status, present (dénormalisé), version | `capacity > 0` ; `0 ≤ present ≤ capacity` sauf `capacity_override` journalisé |
| `turning_checks`      | id, farm_id, incubator_id, due_at, done_at?, done_by?, notes                                                    | une ligne par retournement attendu (couveuse manuelle, R-I-11) |
| `incubation_batches`  | id, farm_id, code, incubator_id, breed_id (toutes les sources de cette race, R-I-10), loaded_at, loaded_by, loaded_on, quantity, present, removed, hatched, transferred, schedule jsonb (snapshot : candling_on, hatch_on, transfer_on, close_on), status, replaces_removal_id?, capacity_forced_reason?, closed_at?, version | `present = quantity − removed − (hatched)` ≥ 0 |
| `batch_sources`       | batch_id, collection_id, egg_lot_id, quantity, egg_age_days                                                       | `egg_age_days ≤ max_storage_days` (vérifié applicatif + trigger) |
| `candlings`           | id, farm_id, batch_id, date, day_number, examined, fertile, clear, dead, doubtful, operator_id, notes            | somme = examined |
| `egg_removals`        | id, farm_id, batch_id, candling_id?, date, day_number, quantity, reason_id, reason_category, photo_file_id?, notes, is_closing bool | quantity > 0 |
| `hatch_records`       | id, farm_id, batch_id, recorded_at, alive, weak, dead_at_hatch                                                   | |
| `chick_transfers`     | id, farm_id, date, rearing_lot_id, housing_id, vaccination_id?, transferred_by                                       | |
| `chick_transfer_lines`| transfer_id, batch_id, quantity                                                                                  | Σ ≤ vivants du chargement |
| `condition_readings`  | id, farm_id, incubator_id, at, temperature_c?, humidity_pct?, event (POWER_CUT…), notes  *(S6)*                 | |

### sales

| Table              | Colonnes principales                                                                                              |
| ------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `customers`        | id, farm_id, name, phone?, whatsapp?, channel_id?, neighborhood?/zone?, type, is_walk_in bool, notes, balance (dénormalisé), created_by, version |
| `price_list_items` | id, farm_id, breed_id? (vide = toutes races), product (CHICK, BREEDER_MALE, BREEDER_FEMALE, HATCHING_EGG, TABLE_EGG, OTHER), age_bracket_id?, sex (ANY/MALE/FEMALE), unit (UNIT/TRAY_30), unit_price, valid_from, valid_to?, created_by |
| `orders`           | id, farm_id, code, customer_id, ordered_on, desired_on?, status, total, delivered_total, paid_total, taken_by, notes, version |
| `order_lines`      | id, order_id, breed_id, product, age_bracket_id?, sex, unit, quantity, unit_price, price_override_reason?, delivered_quantity, desired_on? |
| `reservations`     | id, farm_id, order_line_id, rearing_lot_id? / batch_id? / collection_id? / egg_forecast_date?, quantity, status, priority (date de commande), released_reason? |
| `deliveries`       | id, farm_id, order_id, date, delivered_by, notes                                                                  |
| `delivery_lines`   | id, delivery_id, order_line_id, rearing_lot_id? / animal_id? / collection_id? (œufs), quantity, unit_price, amount |
| `payments`         | id, farm_id, customer_id, order_id?, date, amount_minor, payment_method_id, reference?, received_by, cancelled_at?, cancel_reason? |

### finance / inventory

| Table                | Colonnes principales                                                                                      |
| -------------------- | --------------------------------------------------------------------------------------------------------- |
| `expenses`           | id, farm_id, date, category_id, amount, supplier_id?, description, allocation_type (GENERAL/LOT/GROUP/INCUBATION), allocation_id?, paid_by_user_id? / paid_from_cash bool, payment_status, status, receipt_file_id?, recurring_expense_id?, period (YYYY-MM)? |
| `recurring_expenses` | id, farm_id, label, category_id, estimated_amount, day_of_month, supplier_id?, active                     |
| `stock_items`        | id, farm_id, name, category (FEED, VITAMIN, MEDICINE, VACCINE, LITTER, EQUIPMENT, OTHER), unit, alert_threshold, quantity (dénormalisé), last_unit_cost, health_product_id? |
| `stock_movements`    | id, farm_id, item_id, type, quantity (signée), unit_cost?, date, expense_id?, rearing_lot_id?, group_id?, treatment_id?, measured bool, expires_on?, notes |

Contraintes : `unique(farm_id, recurring_expense_id, period)` (R-D-2) ; `stock_items.quantity ≥ 0` (R-D-3).

### health

| Table                 | Colonnes principales                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| `health_episodes`     | id, farm_id, target_type, animal_id? / rearing_lot_id? / group_id?, start_on, end_on?, status, affected, cases, deaths, severity, suspected_disease?, confirmed_diagnosis?, veterinarian?, notes |
| `symptom_observations`| id, episode_id, symptom_id, observed_at, notes                                                         |
| `health_products`     | id, farm_id, name, kind, active_ingredient?, manufacturer?, form?, withdrawal_days_meat?, withdrawal_days_eggs?, validation_level? (remèdes), source, status |
| `treatments`          | id, farm_id, episode_id?, product_id, target_type, target ids, animals_count, start_at, planned_days, actual_days?, dose, dose_unit, route, quantity_used?, advice_source, administered_by, outcome?, adverse_effects? |
| `vaccinations`        | id, farm_id, rearing_lot_id? / animal_id?, protocol_step_id?, product_id, planned_on, done_on?, quantity_used?, vaccine_batch_no?, vaccine_expires_on?, operator_id?, reaction? |

### alerts / files / sync

| Table                | Colonnes principales                                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| `alerts`             | id, farm_id, type, severity, title, due_on, entity_type, entity_id, dedupe_key, status, snoozed_until?, handled_by?, handled_at? | unique(farm_id, dedupe_key) |
| `push_subscriptions` | id, user_id, farm_id, endpoint, p256dh, auth, user_agent, created_at                                    |
| `files`              | id, farm_id, storage_key, mime, size, width?, height?, uploaded_by                                       |

### Abonnements (ADR 0014)

- `subscriptions` : une ligne par élevage (`kind`, `ends_on`, `seats`, suspension, `version`).
- `subscription_events` : historique des opérations, montant figé, état d'avant pour l'annulation. Jamais effacé.
- `platform_settings` (une ligne) et `platform_tariffs` (une par devise).

### Site d'annonces (ADR 0016)

- `classified_ads` : un numéro WhatsApp, un prénom et un nom (`first_name`, `last_name`), un contenu, un choix (`decision`), un dernier jour payé (`ends_on`), des compteurs. `number` : référence donnée au vendeur. `(phone, request_key)` unique : un envoi répété ne crée rien.
- `ad_photos` : photo déjà réduite, dans le stockage de fichiers (`storage_key`) ou, en attendant, dans la base (`data`), jamais nulle part (R-PA-14) ; sans annonce tant que l'envoi n'est pas fini.
- `ad_payments` : durée, somme figée, décision et auteur. `ad_events` : historique. `ad_reports` : signalements.
- `ad_messages` : messages WhatsApp à envoyer, avec leur heure. `blocked_phones` : numéros bloqués, levés sans être effacés.
- `ad_settings` (une ligne) : paiement allumé ou non (`paid`), prix du mois, durées et remises, numéro et lien de paiement, photos, rappel, adresse du site.
- `market_days` : vues et numéros demandés par jour et par catégorie, pour le tableau de bord ; les compteurs de `classified_ads` gardent le total.
- `market_categories` : catégories, modifiables et ordonnées (`sort`) par la plateforme ; jamais effacées, seulement masquées. `country_profiles.regions` : régions proposées. `market_messages` : messages de la page d'aide.
- Tables de l'ancienne boutique (ADR 0015), gardées mais plus lues : `shops`, `delivery_zones`, `listings`, `listing_photos`, `market_orders`, `market_order_lines`, `market_order_events`, `reviews`, `buyer_profiles`. `farms.market_only` marque un élevage né de cette boutique.
- `phone_codes` : codes WhatsApp hachés, avec expiration et nombre d'essais.

## 4. Vues de lecture (SQL)

Vues ou requêtes dédiées (module `planning`) pour éviter de charger des agrégats en mémoire :

- `v_egg_stock` : collectes avec âge, disponible, état (frais / bientôt / périmé) au jour courant de l'élevage.
- `v_incubator_occupancy` : couveuse, chargements non clos, présents, places libres.
- `v_batch_balance` : P, C, NF, ME*, MT, Rx, E, V par chargement (base des indicateurs).
- `v_group_composition(date)` : fonction SQL renvoyant les reproducteurs d'un groupe à une date.
- `v_customer_balance` : livré, payé, solde par client.
- `v_activity_feed` : dernières entrées du journal, jointes au nom du membre et au libellé de l'objet (fil d'activité, R-T-10).
- `v_member_activity(from,to)` : commandes prises, livraisons, encaissements, dépenses payées par membre.

## 4 bis. Auteurs dans les réponses API

Toute ressource renvoyée par l'API contient un bloc `meta` : `{ createdAt, createdBy: {id, name}, updatedAt, updatedBy: {id, name}, version }` et, selon l'objet, les acteurs (`loadedBy`, `takenBy`, `deliveredBy`, `receivedBy`, `paidBy`…). Les noms sont résolus par une jointure sur `users` (pas de N+1 : include Prisma ou cache mémoire des membres de l'élevage).

## 5. Intégrité : où vivent les règles

| Niveau                  | Exemples                                                                        |
| ----------------------- | ------------------------------------------------------------------------------- |
| `libs/domain` (pur)     | calendrier d'un chargement, âge, validité 7 j, tranches d'âge, taux, prévisions |
| Cas d'usage (transaction) | capacité, disponible, effectifs, statut de commande, audit                    |
| Base de données         | `CHECK ≥ 0`, unicités, exclusion d'affectations, clés étrangères, `farm_id`     |

Les décréments de compteurs se font par **écriture conditionnelle** (`UPDATE … SET available = available − $q WHERE id = $id AND available >= $q`), et l'absence de ligne modifiée = conflit métier (409). Cela protège contre deux associés qui chargent la même collecte au même moment.

## 6. Données de démonstration

Colonne `is_demo bool` sur les tables racines (animaux, groupes, collectes, chargements, lots, clients, commandes, dépenses) ; `DELETE … WHERE is_demo` en cascade, réservé à l'ADMIN (exception à R-T-3, journalisée).
