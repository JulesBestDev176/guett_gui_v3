# Glossaire métier ↔ code

Code en anglais, interface et documentation en français. Un terme absent est ajouté ici **avant** d'être codé. Codes lisibles = affichés à l'utilisateur ; identifiants techniques = UUID v7.

| Français (UI)                 | Code (anglais)          | Table                  | Code lisible        | Définition                                                                  |
| ----------------------------- | ----------------------- | ---------------------- | ------------------- | --------------------------------------------------------------------------- |
| Élevage                       | `Farm`                  | `farms`                | —                   | Exploitation partagée par les associés ; porte pays, devise, locale, fuseau |
| Profil pays                   | `CountryProfile`        | `country_profiles`     | `SN`, `CI`…         | Valeurs par défaut d'un pays (devise, fuseau, paiements…)                   |
| Horloge                       | `Clock`                 | service                | —                   | Source unique de « maintenant / aujourd'hui » dans le fuseau de l'élevage   |
| Utilisateur                   | `User`                  | `users`                | —                   | Personne avec un compte                                                     |
| Membre / associé              | `Membership`            | `memberships`          | —                   | Lien utilisateur ↔ élevage avec un rôle                                     |
| Invitation                    | `Invitation`            | `invitations`          | —                   | Lien à usage unique pour rejoindre un élevage                               |
| Abonnement                    | `Subscription`          | `subscriptions`        | —                   | Droit de saisie d'un élevage : essai, payé ou offert, avec une date de fin (ADR 0014) |
| Place                         | `seat`                  | colonne                | —                   | Compte actif compris dans l'abonnement                                      |
| Opération d'abonnement        | `SubscriptionEvent`     | `subscription_events`  | —                   | Renouvellement, changement de places, offre, suspension, rétablissement     |
| Essai / délai                 | `trial` / `grace`       | réglages               | —                   | Jours gratuits à l'inscription / jours de saisie laissés après la fin       |
| Plateforme                    | `Platform`              | `platform_settings`    | —                   | Ce que gère l'administrateur de Ngunu gui, au-dessus des élevages           |
| Tarif                         | `PlatformTariff`        | `platform_tariffs`     | —                   | Prix de base et prix par collaborateur, par mois et par devise              |
| Site d’annonces               | `Market`                | module                 | —                   | « Daaral Bi » (`MARKET_NAME`), « le lieu où l’on vend les bêtes » en wolof : site public où un vendeur publie sans compte (ADR 0016) |
| Annonce                       | `ClassifiedAd`          | `classified_ads`       | —                   | Animal, produit ou matériel proposé par un numéro WhatsApp, en ligne pour une durée payée. Chemin d’API `listings` |
| Photo d’annonce               | `AdPhoto`               | `ad_photos`            | —                   | Image réduite par le navigateur |
| Vendeur, annonceur            | `Advertiser`            | —                      | —                   | Personne reconnue par son numéro WhatsApp, sans compte ; prénom `firstName`, nom `lastName` |
| Paiement d’annonce            | `AdPayment`             | `ad_payments`          | —                   | Durée demandée et somme attendue, confirmées ou refusées par la plateforme |
| Durée proposée                | `AdOffer`               | réglages               | —                   | Nombre de mois, remise et prix total |
| Signalement                   | `AdReport`              | `ad_reports`           | —                   | Problème indiqué par un visiteur sur une annonce |
| Historique d’annonce          | `AdEvent`               | `ad_events`            | —                   | Chaque geste du vendeur ou de la plateforme |
| Message au vendeur            | `AdMessage`             | `ad_messages`          | —                   | Message WhatsApp en attente ou envoyé |
| Numéro bloqué                 | `BlockedPhone`          | `blocked_phones`       | —                   | Numéro qui ne peut plus publier |
| Réglages des annonces         | `AdSettings`            | `ad_settings`          | —                   | Prix du mois, durées, paiement, photos, rappel |
| Catégorie                     | `MarketCategory`        | `market_categories`    | —                   | Famille d’annonces : volaille, moutons, matériel avicole (`EQUIPMENT`)… |
| Langue de l’application       | `Language`              | —                      | `fr`, `ar`          | Langue des écrans, choisie sur l’appareil ; `SpokenLang` pour l’assistant (`fr`, `wo`, `ar`) |
| Langue du site d’annonces     | `MarketLanguage`        | `classified_ads.language` | `fr`, `ar`       | Langue choisie par le lecteur ; sur une annonce, celle des messages au vendeur. Nom arabe d’une catégorie : `labelAr` |
| Journée du site               | `MarketDay`             | `market_days`          | —                   | Vues et numéros demandés, par jour et par catégorie |
| Message reçu                  | `MarketMessage`         | `market_messages`      | —                   | Message envoyé à la plateforme depuis la page d’aide |
| Code WhatsApp                 | `PhoneCode`             | `phone_codes`          | —                   | Code haché à usage unique qui prouve un numéro |
| Boutique seule                | `marketOnly`            | colonne                | —                   | Élevage né de l’ancienne boutique en ligne (ADR 0015), qui n’utilise pas encore l’application |
| Boîte d’envoi                 | `EmailOutbox`           | `email_outbox`         | —                   | Demande d’e-mail différée ; contenu sensible chiffré jusqu’à livraison      |
| Réinitialisation du mot de passe | `PasswordReset`       | `password_resets`      | —                   | Jeton haché, à usage unique et à durée limitée pour changer le mot de passe |
| Assistant                     | `Assistant`             | —                      | —                   | Fait à la voix ou au texte ce qui se fait à l'écran, après confirmation ; français et wolof |
| Dictée                        | `Transcription`         | aucune                 | —                   | Texte tiré d'un son ; ni l'un ni l'autre n'est conservé                     |
| Service vocal                 | `Voice`                 | aucune                 | —                   | Service Python qui écoute et parle (`apps/voice`), facultatif               |
| Journal                       | `AuditLog`              | `audit_logs`           | —                   | Qui, quoi, quand, avant/après, motif                                        |
| Race                          | `Breed`                 | `breeds`               | code court `GOL`, `RBW` | Créée par l'éleveur (Goliath, Rainbow…), avec paramètres d'incubation et de croissance |
| Préférence d'origine          | `originPreference`      | `farm_settings`        | —                   | Achat externe / gardé dans l'élevage, pour mâles et femelles ; oriente le plan |
| Lignée                        | `Lineage`               | `lineages`             | —                   | Origine généalogique (souvent l'éleveur vendeur du mâle) ≠ race              |
| Fournisseur                   | `Supplier`              | `suppliers`            | —                   | Éleveur, vendeur d'aliment, pharmacie, matériel                             |
| Animal / reproducteur         | `Animal`                | `animals`              | bague `M-003`, `F-012` | Fiche individuelle                                                       |
| Génération                    | `generation`            | colonne                | G0, G1…             | G0 = acheté ; né ici = max(parents) + 1                                     |
| Père probable                 | `ProbableSire`          | vue calculée           | —                   | Mâle présent dans le groupe à la ponte ; jamais certain                     |
| Événement animal              | `AnimalEvent`           | `animal_events`        | —                   | Achat, naissance, entrée en repro, isolement, vente, décès, réforme         |
| Bâtiment / poussinière        | `Housing`               | `housings`             | —                   | Poussinière, croissance, reproducteurs, isolement ; capacité                |
| Groupe de reproduction        | `BreedingGroup`         | `breeding_groups`      | `G1`                | Mâles + femelles qui produisent ensemble                                    |
| Affectation                   | `BreederAssignment`     | `breeder_assignments`  | —                   | Période d'appartenance à un groupe                                          |
| Collecte (ponte du jour)      | `EggCollection`         | `egg_collections`      | —                   | Ponte d'un jour et d'un groupe : collectés, défauts, aptes                  |
| Lot d'œufs                    | `EggLot`                | `egg_lots`             | `L-GOL-2026-012`    | Collectes d'une race (et d'un groupe) sur une période de N jours (paramètre) |
| Nature d'œuf                  | `EggFertility`          | colonne                | —                   | Fécondable (groupe avec mâle) / non fécondé (groupe sans mâle)             |
| Œuf à couver / de consommation | `HATCHING_EGG` / `TABLE_EGG` | produit          | —                   | Produits vendus : œuf fécondé à couver / œuf de consommation               |
| Mouvement d'œufs              | `EggMovement`           | `egg_movements`        | —                   | Sortie d'une collecte : couveuse, consommation, vente, perte, périmé, ajustement |
| Couveuse                      | `Incubator`             | `incubators`           | `C1`                | Équipement automatique ou manuel, avec son nombre de places                |
| Retournement                  | `TurningCheck`          | `turning_checks`       | —                   | Retournement manuel fait (qui, quand) pour une couveuse manuelle           |
| Chargement (ajout)            | `IncubationBatch`       | `incubation_batches`   | `C1-012`            | Œufs mis en couveuse ensemble ; porte son calendrier J7/J21/J22/J24         |
| Origine du chargement         | `BatchSource`           | `batch_sources`        | —                   | Collecte + lot + quantité + âge à l'entrée                                  |
| Mirage                        | `Candling`              | `candlings`            | —                   | Contrôle d'un chargement                                                    |
| Retrait d'œuf                 | `EggRemoval`            | `egg_removals`         | —                   | Sortie d'œufs d'un chargement avec motif et jour                            |
| Motif de retrait              | `WithdrawalReason`      | `withdrawal_reasons`   | —                   | Non fécondé, mort embryonnaire…                                             |
| Éclosion                      | `HatchRecord`           | `hatch_records`        | —                   | Éclos vivants / faibles / morts pour un chargement                          |
| Sortie de couveuse            | `ChickTransfer`         | `chick_transfers`      | —                   | Passage des poussins vers un lot d'élevage (+24 h)                          |
| Clôture                       | `close` (action)        | —                      | —                   | Fin d'un chargement à J24, tous les œufs expliqués                          |
| Lot d'élevage                 | `RearingLot`            | `rearing_lots`         | `P-GOL-2026-031`        | Poussins/sujets d'une race suivis collectivement                             |
| Origine du lot                | `RearingLotOrigin`      | `rearing_lot_origins`  | —                   | Lien lot ↔ chargement ↔ lot d'œufs, quantité                                |
| Événement de lot              | `LotEvent`              | `lot_events`           | —                   | Entrée, décès, vente, réforme, tri, promotion, déplacement, ajustement      |
| Tranche d'âge                 | `AgeBracket`            | `age_brackets`         | `1J`, `1S`, `1M`…   | Intervalle d'âge en jours, base de la grille de prix                        |
| Grille de prix                | `PriceListItem`         | `price_list_items`     | —                   | Prix par produit × tranche × sexe, daté                                     |
| Pesée                         | `Weighing`              | `weighings`            | —                   | Poids d'un lot (échantillon) ou d'un animal                                 |
| Client                        | `Customer`              | `customers`            | —                   | Fiche client, canal d'arrivée (réseaux, quartier, appel direct…)           |
| Canal d'arrivée               | `CustomerChannel`       | `customer_channels`    | —                   | D'où vient le client                                                        |
| Auteur / acteur               | `createdBy`, `updatedBy`, `soldBy`, `deliveredBy`, `receivedBy`, `paidBy`… | colonnes | — | Qui a ajouté, modifié, vendu, livré, encaissé, payé |
| Activité                      | `ActivityFeed`          | vue sur `audit_logs`   | —                   | Fil des actions récentes des associés                                      |
| Commande                      | `Order`                 | `orders`               | `CMD-2026-045`      | Brouillon → réservée → confirmée → partiellement livrée → livrée / annulée  |
| Ligne de commande             | `OrderLine`             | `order_lines`          | —                   | Produit, tranche, sexe, quantité, prix                                      |
| Réservation                   | `Reservation`           | `reservations`         | —                   | Quantité bloquée sur un lot ou un chargement                                |
| Livraison                     | `Delivery`              | `deliveries`           | —                   | Sortie réelle de sujets vers un client                                      |
| Paiement / acompte            | `Payment`               | `payments`             | —                   | Argent reçu d'un client                                                     |
| Dépense                       | `Expense`               | `expenses`             | —                   | Argent dépensé par l'élevage                                                |
| Dépense mensuelle             | `RecurringExpense`      | `recurring_expenses`   | —                   | Modèle générant une dépense « à confirmer » chaque mois                     |
| Article de stock              | `StockItem`             | `stock_items`          | —                   | Aliment, vitamine, médicament, vaccin, litière…                             |
| Mouvement de stock            | `StockMovement`         | `stock_movements`      | —                   | Achat, consommation, perte, ajustement                                      |
| Épisode sanitaire             | `HealthEpisode`         | `health_episodes`      | —                   | Problème de santé sur animal, groupe ou lot                                 |
| Symptôme                      | `Symptom`               | `symptoms`             | —                   | Référentiel ; observations horodatées                                       |
| Produit de santé / remède     | `HealthProduct`         | `health_products`      | —                   | Médicament, vaccin, vitamine, remède traditionnel (`kind`)                  |
| Traitement                    | `Treatment`             | `treatments`           | —                   | Administration d'un produit à une cible                                     |
| Protocole de vaccination      | `VaccinationProtocol`   | `vaccination_protocols`| —                   | Âge → vaccin                                                                |
| Vaccination                   | `Vaccination`           | `vaccinations`         | —                   | Prévue / réalisée                                                           |
| Alerte / tâche                | `Alert`                 | `alerts`               | —                   | À faire, avec échéance ; traitée ou reportée                                |
| Prévision                     | `Forecast`              | calculée               | —                   | Résultat `kind: 'forecast'` avec hypothèses et fiabilité                    |

## Statuts (enums)

| Objet               | Valeurs                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------- |
| Rôle                | `ADMIN`, `MANAGER`, `VIEWER`                                                              |
| Animal              | `GROWING`, `ACTIVE_BREEDER`, `RESTING`, `ISOLATED`, `SICK`, `SOLD`, `DEAD`, `CULLED`      |
| Origine animal      | `PURCHASED`, `BORN_ON_FARM`, `INITIAL_IMPORT`                                             |
| Groupe              | `PREPARING`, `ACTIVE`, `SUSPENDED`, `CLOSED`                                              |
| Lot d'œufs          | `OPEN` (période en cours), `CLOSED` (période finie), `DEPLETED`                           |
| Nature d'œuf        | `FERTILE_EXPECTED`, `NON_FERTILE`                                                         |
| Type de couveuse    | `AUTOMATIC`, `MANUAL`                                                                     |
| Préférence d'origine | `PURCHASE`, `IN_HOUSE`, `BOTH`                                                           |
| Mouvement d'œufs    | `INCUBATION`, `SALE_HATCHING`, `SALE_TABLE`, `HOUSEHOLD`, `LOSS`, `EXPIRED`, `ADJUSTMENT` |
| Couveuse            | `ACTIVE`, `MAINTENANCE`, `OUT_OF_SERVICE`                                                 |
| Chargement          | `INCUBATING`, `HATCHING`, `CLOSED`, `CANCELLED`                                           |
| Catégorie de retrait | `INFERTILE`, `EARLY_DEATH`, `MID_DEATH`, `LATE_DEATH`, `DEAD_IN_SHELL`, `CRACKED`, `CONTAMINATED`, `OTHER` |
| Lot d'élevage       | `ACTIVE`, `CLOSED` ; objectif `SALE`, `RENEWAL`, `MIXED` ; sexe `MIXED`, `MALE`, `FEMALE` |
| Événement de lot    | `TRANSFER_IN`, `DEATH`, `SALE`, `CULL`, `SPLIT_OUT`, `SPLIT_IN`, `PROMOTION`, `MOVE`, `ADJUSTMENT` |
| Commande            | `DRAFT`, `RESERVED`, `CONFIRMED`, `PARTIALLY_DELIVERED`, `DELIVERED`, `CANCELLED`         |
| Réservation         | `ACTIVE`, `CONSUMED`, `RELEASED`, `WAITLIST`                                              |
| Moyen de paiement   | **référentiel** `payment_methods` par élevage, semé selon le pays (Sénégal : `CASH`, `WAVE`, `ORANGE_MONEY`, `FREE_MONEY`, `BANK_TRANSFER`, `OTHER`) |
| Système d'unités    | `METRIC`, `IMPERIAL`                                                                      |
| Mode de taxe        | `NONE`, `INCLUDED`, `ADDED` (V2)                                                           |
| Dépense             | `PENDING_CONFIRMATION`, `CONFIRMED`, `CANCELLED` ; paiement `PAID`, `UNPAID`              |
| Épisode             | `ONGOING`, `CLOSED`                                                                       |
| Validation remède   | `INTERNAL_ANECDOTE`, `TO_VERIFY`, `PROFESSIONAL_OPINION`                                  |
| Origine du conseil  | `VETERINARIAN`, `PACKAGE_LEAFLET`, `VALIDATED_PROTOCOL`, `INTERNAL_EXPERIENCE`, `OTHER`   |
| Alerte              | `OPEN`, `DONE`, `SNOOZED`, `DISMISSED` ; gravité `INFO`, `WARNING`, `CRITICAL`            |
| Synchro hors ligne  | `PENDING`, `SYNCED`, `FAILED`, `CONFLICT`                                                 |
| Fiabilité prévision | `HISTORY`, `WEAK_HISTORY`, `DEFAULT_ASSUMPTION`                                           |
