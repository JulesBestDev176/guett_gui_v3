# Audit de Guett Gui V3

Revue du 16 décembre 2026. Périmètre étudié dans le code de la copie `vodyanoy` qui sert le port 4200, avec une configuration de développement en mode démo. Les références de fichiers ci-dessous sont relatives à cette copie. Le rapport est enregistré dans le projet principal.

Les constats découlent d’une lecture statique du frontend, de l’API et des docs. Les scénarios de concurrence, le service worker de production, les autorisations de chaque rôle et la présentation sur appareils n’ont pas fait l’objet d’une campagne de tests. Les risques conditionnels sont indiqués comme tels.

## Sécurité et intégrité

| Priorité | Constat | Impact et correction |
| --- | --- | --- |
| Haute | **File hors ligne commune à tous les comptes du navigateur.** `apps/web/src/app/core/offline/outbox.ts:6` ne stocke aucune identité liée à la saisie. Le rejeu utilise la session courante. `core/auth/session.ts:76` efface la session et le cache de requêtes à la déconnexion, tandis que la file IndexedDB persiste. | Sur un appareil partagé, la file peut afficher des libellés du compte précédent et réattribuer des écritures si la session suivante a accès à la cible. Associer chaque entrée à l’utilisateur et à l’élevage, bloquer tout rejeu sous une identité différente et avertir avant la déconnexion. |
| Haute | **Idempotence non atomique.** `apps/api/src/core/idempotency.interceptor.ts:28` recherche la clé avant d’exécuter l’écriture métier, puis enregistre la réponse après coup. L’échec de l’enregistrement est ignoré. | Des requêtes concurrentes peuvent traverser la vérification avant l’enregistrement. Un incident entre l’écriture et l’enregistrement peut aussi permettre un second traitement. Réserver la clé avant l’exécution et coordonner la transaction métier avec la conservation du résultat. |
| Haute, à valider en production | **Cache PWA très large pour les lectures authentifiées.** `apps/web/ngsw-config.json:17` couvre tout `/api/v1/**` pendant un jour. La déconnexion purge le cache TanStack. | Vérifier le cloisonnement effectif du cache du service worker lors d’un changement de compte, particulièrement hors connexion. Restreindre les routes mises en cache, prévoir une purge vérifiable et tester sur un build de production avec deux comptes. |
| Moyenne | **Cible d’un épisode de santé insuffisamment validée.** `apps/api/src/modules/health/application/health.service.ts:59` accepte une cible sans libellé résolu et enregistre sa référence. | Un épisode peut rester rattaché à une cible introuvable dans l’élevage. Contrôler l’existence et l’appartenance de la référence selon son type avant l’écriture. Le code consulté ne démontre aucune lecture de données d’un autre élevage. |

L’API comporte des gardes globaux d’authentification et de politiques, une limitation de débit, Helmet et des filtres par élevage dans les chemins consultés. Les paramètres de l’hébergement, les dépendances déployées, les sauvegardes et les droits de chaque endpoint restent à contrôler.

## Fonctionnalités et cohérence métier

| Priorité | Parcours | Écart |
| --- | --- | --- |
| Haute | Hors connexion | F-20-2 couvre notamment le mirage, les retraits, les éclosions et les dépenses simples. Les appels identifiés à `Outbox.send` concernent la ponte, les décès et le retournement des œufs. Le message global « vos saisies seront envoyées plus tard » promet une couverture plus large que l’implémentation. |
| Haute | Santé, alertes, fiches de lots | Sur la fiche de lot, l’absence de données déclenche l’état de chargement, y compris après un échec. La liste des alertes peut afficher « Aucune alerte » si la requête échoue. Prévoir des états distincts avec un bouton Réessayer et un traitement explicite des réponses 403 et 404. Références dans `features/flock/pages/lot.ts:71` et `features/today/pages/alerts.ts:15`. |
| Moyenne | Lots d’élevage | La fiche permet de saisir une pesée, mais aucune courbe de poids n’apparaît dans le template de `features/flock/pages/lot.ts`. La fiche cible la prévoit dans `docs/design/ECRANS.md:41`. Confirmer la version attendue, la fonctionnalité complète de courbe comparée étant planifiée en S5. |
| Moyenne | Alertes | L’écran propose « Traité » et « Demain ». L’historique prévu par F-19-2 n’a pas d’accès apparent depuis cette vue. Vérifier la disponibilité des alertes traitées et reportées dans le modèle et dans l’interface. |
| Moyenne | Données clients | L’API expose une action d’anonymisation dans `apps/api/src/modules/sales/api/sales.controller.ts:45`. Aucun parcours d’export des données du client n’a été repéré dans la fiche ou ce contrôleur, alors que PRIV-3 prévoit export et anonymisation. |
| Documentation | Reproducteurs | Les anciennes routes d’animaux et de groupes redirigent vers les reproducteurs par race. Le projet possède un plan de simplification dédié. Aligner les historiques, la documentation fonctionnelle et les cas de recette sur le modèle actuel avant de considérer les anciennes fiches comme des fonctionnalités manquantes. |

## Design, accessibilité et qualité

- **États d’écran incohérents.** Le référentiel exige chargement, vide, erreur, accès refusé et hors ligne. Les traitements explicites d’erreur sont présents sur certains écrans, dont la ponte et les disponibilités, et restent absents des fiches et listes relevées ci-dessus. Réutiliser les composants d’état existants en préservant les actions adaptées à chaque contexte.
- **Terminologie visible.** Le titre de la route des reproducteurs emploie « Pool de reproducteurs », alors que le formulaire santé utilise « Groupes de reproducteurs ». Vérifier avec le modèle métier si ces libellés désignent bien la même entité, puis choisir un terme visible cohérent entre ponte, santé et gestion des reproducteurs.
- **Composants accessibles à préserver.** Les feuilles du bas utilisent le dialogue natif, un bouton de fermeture nommé et une cible de 44 px. Le contraste, les cibles sur les autres écrans, la navigation clavier complète et l’affichage mobile restent à mesurer.
- **Recette de régression à faire en mode API.** Tester les parcours ponte → stock → couvaison → mirage à J−1, J et J+1 → sortie → lot → vente, puis santé sur un lot et un groupe, du point de vue d’un administrateur, d’un gestionnaire et d’un lecteur. Ajouter un passage avec perte de réseau et changement de compte sur une même installation. Faire la recette sur données de test.

## Ordre de traitement proposé

1. Cloisonner les données hors ligne et sécuriser la déduplication des écritures.
2. Fiabiliser la validation des cibles et distinguer les réponses vides, indisponibles et interdites.
3. Aligner l’interface sur les parcours hors ligne réellement pris en charge, puis compléter la couverture attendue.
4. Terminer la recette mobile et les fonctionnalités documentées selon la version cible.

## Corrections appliquées

- La copie `vodyanoy` associe chaque saisie hors ligne à son compte et à son élevage. Le rejeu vérifie ces deux identités auprès de l’API. L’interface avertit avant une déconnexion et bloque les entrées anciennes dont le propriétaire est inconnu.
- Une déconnexion explicite empêche la restauration automatique de la session, même si la coupure réseau a empêché la révocation du cookie sur le serveur.
- L’API réserve les clés d’idempotence avant l’exécution. Une requête concurrente obtient un conflit si le résultat est encore en attente. Une erreur serveur qui laisse le résultat incertain conserve la réservation pour éviter un doublon. Le rapprochement d’une réservation bloquée après incident reste une opération à définir.
- Les lectures API authentifiées passent hors du cache du service worker, y compris lorsqu’un ancien worker contrôle l’onglet. Le cache statique de la PWA est conservé. La réouverture d’une page privée après redémarrage hors ligne n’est pas couverte par cette correction.
- La file prend aussi en charge le mirage, les retraits, les éclosions, les sorties d’œufs et les dépenses. Une confirmation mentionne la mise en attente et les validations serveur s’appliquent au rejeu.
- Les épisodes de santé exigent une cible existante dans l’élevage. Les alertes, la fiche de lot et la fiche client proposent un état d’erreur avec une action de relance.
- Les alertes affichent les 50 dernières actions de traitement ou de report. La fiche de lot présente les pesées existantes sous forme de barres, à partir des événements enregistrés. La fiche client propose à l’administrateur un export JSON des données affichées et une action d’anonymisation avec confirmation.
- Les contrôles de contraste, de clavier, de compatibilité sur appareils, de configuration de production et de couverture complète des rôles restent à mener. La courbe comparée entre lots et le cache privé cloisonné restent des chantiers distincts.

### Vérifications

- Compilation Angular et build de l’API réussis. Trois tests PostgreSQL ciblés passent, dont la soumission concurrente d’un même achat, son rejeu et la création d’un article avec un achat décimal.
- Recette Edge en mode démo, dans un profil isolé. Une dépense soumise hors ligne est apparue dans la file du compte d’origine, est restée absente après connexion sous un autre compte, puis a été envoyée une seule fois au retour du premier compte.
