# Checklists

À copier dans la description de PR, de version ou de mise en production et à cocher. Une case non cochée doit être justifiée.

## 1. Définition de « fini » (une tâche)

- [ ] Le comportement correspond aux F / UC / R cités par la tâche.
- [ ] Chaque règle `R-…` concernée a un test nommé avec son identifiant (C-T-1).
- [ ] Cas nominal + cas d'erreur + cas limite testés ; bogue corrigé ⇒ test de non-régression.
- [ ] Route(s) : politique CASL, profil throttler, `Idempotency-Key` / `If-Match`, validation `.strict()`, `meta` dans la réponse.
- [ ] Écran(s) : 5 états, `audit-meta`, clés de traduction, pipes `money/localDate/qty`, `*ableTo`, cibles 44 px, e2e mobile.
- [ ] Rien en dur : race, durée, devise, fuseau, indicatif, moyen de paiement (C-G-7, C-L-2).
- [ ] `nx affected -t lint typecheck test build` vert ; couverture au-dessus des seuils ; budgets respectés.
- [ ] Migration éventuelle rétrocompatible (C-B-5) et revue du SQL.
- [ ] Documentation à jour (glossaire, API, règles, ADR) ; tâche cochée dans [TASKS](../plan/TASKS.md) dans le même commit.

## 2. Revue de code

**Métier**
- [ ] Les quantités partagées sont décrémentées par écriture conditionnelle (C-A-8).
- [ ] Les écritures sont dans une transaction avec l'audit ; événements après commit (C-A-7).
- [ ] Les paramètres utilisés par un calcul daté sont copiés (R-T-9).
- [ ] Aucune suppression physique (R-T-3) ; corrections par opération inverse motivée.
- [ ] Prévisions marquées, indicateurs `null` + raison si données insuffisantes.

**Sécurité**
- [ ] Pas d'accès sans contexte d'élevage ; `farmId` jamais lu depuis le client (C-S-1).
- [ ] Objet d'un autre élevage ⇒ 404 (test isolement ajouté pour la nouvelle route).
- [ ] Pas de donnée personnelle ni secret dans logs, URL, push, erreurs (C-S-6).
- [ ] Entrées bornées (longueurs, tailles), fichiers contrôlés, exports neutralisés.
- [ ] Pas de nouvelle dépendance non justifiée ; licence vérifiée.

**Performance**
- [ ] Pas de N+1 ; index pour toute nouvelle requête de liste ; pagination.
- [ ] Pas de calcul lourd dans un template Angular (utiliser `computed`) ; `track` dans `@for`.
- [ ] Pas d'import lourd dans le bundle initial.

**Lisibilité**
- [ ] Noms conformes au glossaire ; fonctions courtes ; pas de code mort ; commentaires utiles uniquement.

## 3. Livraison en production

**Avant**
- [ ] Toutes les tâches du lot sont « fini » ; recette utilisateurs (UAT) du lot validée, anomalies bloquantes corrigées.
- [ ] CI verte sur `main` (lint, tests, e2e, Lighthouse, CodeQL, Trivy, audit).
- [ ] ZAP baseline sur la recette : aucune alerte haute (SEC-16).
- [ ] k6 si version majeure ou modèle de données modifié (PERF-5/6).
- [ ] Migrations jouées sur une copie anonymisée de la production + e2e de fumée (REL-9).
- [ ] Sauvegarde fraîche vérifiée (taille, date, restauration de contrôle si migration lourde).
- [ ] `CHANGELOG.md` et numéro de version ; note de version en français simple pour les associés.
- [ ] Variables d'environnement nouvelles ajoutées sur le serveur et dans `.env.example`.
- [ ] Fenêtre de déploiement annoncée si coupure (> 1 min).

**Pendant**
- [ ] Déploiement par tag `vX.Y.Z` ; migrations appliquées ; `/ready` vert.
- [ ] Tests de fumée en production : connexion, Aujourd'hui, ponte (sur un élevage de test), liste des commandes.

**Après**
- [ ] Logs sans erreur nouvelle pendant 30 min ; taux de 5xx < 1 %.
- [ ] Bannière de mise à jour visible sur un téléphone ; ancienne version toujours fonctionnelle (REL-8).
- [ ] Plan de retour arrière prêt : image précédente + migration compatible (pas de `down` destructive).

## 4. Mise en service initiale (go-live)

**Serveur et domaine**
- [ ] VPS (2 vCPU, 4 Go, 80 Go SSD), Ubuntu LTS à jour, mises à jour de sécurité automatiques.
- [ ] Utilisateur non root, SSH par clé uniquement, root désactivé, ufw (22/80/443), fail2ban, NTP actif.
- [ ] Docker + Coolify (Traefik, TLS automatique) ; nom de domaine et DNS (A/AAAA, CAA).
- [ ] E-mail : domaine d'envoi avec SPF, DKIM, DMARC ; test mail-tester ≥ 9/10 (REL-13).
- [ ] Clés VAPID, secrets JWT, mots de passe base/S3 générés (≥ 32 caractères aléatoires), stockés dans un gestionnaire de mots de passe de l'admin technique.

**Données et sécurité**
- [ ] Base non exposée ; utilisateur applicatif sans droits `UPDATE/DELETE` sur `audit_logs` ; utilisateur de migration séparé.
- [ ] Sauvegardes automatiques hors site actives ; **restauration testée sur serveur vierge** (REL-3), procès-verbal rédigé.
- [ ] Supervision et alertes actives (REL-12) ; test d'une alerte reçue.
- [ ] CGU et politique de confidentialité publiées ; démarche CDP vérifiée (PRIV-4).

**Application**
- [ ] Élevage créé, pays Sénégal, devise FCFA, fuseau Dakar vérifiés ; races, groupes, couveuses, prix saisis (situation initiale).
- [ ] Les associés ont leurs comptes, ont installé la PWA, ont activé les notifications ; l'admin a activé la double authentification.
- [ ] Données d'exemple supprimées.
- [ ] Courte formation (30 min) : ponte, chargement, mirage, sortie, vente rapide, dépense ; aide-mémoire d'une page remis.
- [ ] Période de double saisie (cahier + app) d'au moins un cycle de couvaison (24 jours) ; comparaison des chiffres.

## 5. Incident

1. Constater : symptôme, heure, utilisateurs touchés, code incident affiché.
2. Contenir : si corruption ou fuite, mettre l'app en maintenance (page statique Caddy), révoquer les sessions si compte compromis, faire pivoter les secrets exposés.
3. Diagnostiquer avec les logs (`requestId`), `job_runs`, supervision.
4. Corriger : test qui reproduit ⇒ correctif ⇒ livraison (checklist 3) ; restauration (PITR) si perte de données.
5. Informer les associés (message simple) ; post-mortem écrit dans `docs/exploitation/incidents/AAAA-MM-JJ.md` avec actions de prévention.

## 6. Exploitation courante

| Fréquence | Action |
| --------- | ------ |
| Quotidienne (automatique) | sauvegarde + vérification, job d'alertes, contrôle d'intégrité, supervision |
| Hebdomadaire | lecture des alertes de supervision et des erreurs front ; espace disque |
| Mensuelle | test de restauration ; mises à jour de dépendances (Renovate) ; mises à jour serveur ; revue des comptes actifs |
| Trimestrielle | rotation des secrets ; revue des versions LTS (Node, Angular, Nest, PostgreSQL) ; revue des performances (`pg_stat_statements`) |
| Annuelle | revue des CGU/confidentialité ; test de reprise complet ; renouvellement du nom de domaine |
