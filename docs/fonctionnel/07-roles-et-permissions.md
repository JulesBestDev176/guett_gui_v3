# Rôles et permissions

Implémentation : CASL côté API (source de vérité) et côté Angular (affichage seulement). Détails techniques : [architecture/04-securite.md](../architecture/04-securite.md).

## Rôles

| Rôle (code)            | Description                                                         |
| ---------------------- | ------------------------------------------------------------------- |
| `ADMIN` Administrateur | Associé qui administre l'élevage : tout faire, y compris les membres |
| `MANAGER` Gestionnaire | Associé qui gère l'activité : tout le métier, pas l'administration   |
| `VIEWER` Lecteur       | Consultation (comptable, conseiller, membre de la famille)           |

Les rôles sont fixes en V1 (pas d'éditeur de permissions) : c'est suffisant pour quelques associés et beaucoup plus simple à sécuriser. Un rôle `OPERATOR` (saisie terrain sans finances) pourra être ajouté si un employé utilise l'app (voir [QUESTIONS](QUESTIONS.md)).

## Matrice

Actions : `read`, `create`, `update`, `cancel` (annulation/correction motivée), `manage` (tout). Sujets CASL entre parenthèses.

| Ressource                                                     | ADMIN    | MANAGER            | VIEWER |
| ------------------------------------------------------------- | -------- | ------------------ | ------ |
| Élevage, paramètres sensibles (`Farm`, `FarmSettings`)        | manage   | read               | read   |
| Membres, invitations (`Membership`, `Invitation`)             | manage   | read (liste)       | —      |
| Journal d'activité (`AuditLog`)                               | read tout | read (objets métier) | read (objets métier) |
| Auteurs, historique d'une fiche, activité récente             | read     | read               | read   |
| Référentiels (`Breed`, `Lineage`, `WithdrawalReason`, `Symptom`, `ExpenseCategory`, `StockCategory`, `VaccinationProtocol`, `PriceList`) | manage | manage | read |
| Cheptel, groupes (`Animal`, `BreedingGroup`, `BreederAssignment`) | manage | manage           | read   |
| Ponte, œufs (`EggCollection`, `EggLot`, `EggMovement`)        | manage   | manage             | read   |
| Couveuses, chargements (`Incubator`, `IncubationBatch`, `Candling`, `EggRemoval`, `HatchRecord`) | manage | manage | read |
| Forcer la capacité d'une couveuse (`IncubationBatch.forceCapacity`) | ✔   | —                  | —      |
| Lots d'élevage, bâtiments (`RearingLot`, `Housing`, `Weighing`) | manage | manage             | read   |
| Santé (`HealthEpisode`, `Treatment`, `Vaccination`, `HealthProduct`) | manage | manage        | read   |
| Clients, commandes, livraisons, paiements (`Customer`, `Order`, `Delivery`, `Payment`) | manage | manage | read |
| Dépenses, fournisseurs, stocks (`Expense`, `RecurringExpense`, `Supplier`, `StockItem`, `StockMovement`) | manage | manage | read |
| Rapports, exports (`Report`)                                  | ✔        | ✔                  | ✔      |
| Export complet / sauvegarde (`FarmExport`)                    | ✔        | —                  | —      |
| Supprimer les données d'exemple (`DemoData`)                  | ✔        | —                  | —      |
| Alertes (`Alert`)                                             | manage   | manage             | read   |
| Boutique en ligne : vitrine, annonces, commandes, zones (`Market`) | manage | manage | read |
| Son propre compte d'acheteur (`Account`)                      | manage   | manage             | manage |

## Plateforme

L'administrateur de la plateforme (`Platform`) n'est pas un rôle d'élevage : c'est un compte cité dans `PLATFORM_ADMINS` sur le serveur (ADR 0014). Lui seul lit et modifie les abonnements et les tarifs. Il ne voit ni les ventes, ni l'argent, ni les clients des autres élevages. La page Abonnement d'un élevage est lisible par tous ses membres.

## Boutique en ligne

Un acheteur est un compte sans élevage : il ne lit et ne modifie que son propre compte (`Account`), et peut ouvrir une boutique. Un visiteur sans compte lit le catalogue, commande, puis suit sa commande avec son numéro et son téléphone. La plateforme (`Platform`) contrôle les boutiques et voit les commandes passées sur le site, pas les ventes tenues dans l'application (ADR 0015).

## Règles complémentaires

- Aucun rôle ne supprime physiquement une donnée métier (R-T-3) : `cancel` = annulation motivée.
- Un membre ne peut pas modifier son propre rôle ni se désactiver s'il est le dernier ADMIN (R-M-1).
- Les permissions sont évaluées **par élevage** : un utilisateur peut être ADMIN d'un élevage et VIEWER d'un autre.
- **Qui a fait quoi** (R-T-10) est visible par **tous** les membres sur les objets métier : c'est une exigence de transparence entre associés, pas un privilège d'administrateur.
- Les montants restent visibles au VIEWER (option « masquer les finances aux lecteurs » dans les paramètres : V1.1).
