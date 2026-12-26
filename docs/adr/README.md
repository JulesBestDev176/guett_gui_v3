# Décisions d'architecture (ADR)

Format : `NNNN-sujet.md` — **Statut**, **Contexte**, **Décision**, **Conséquences**. Une décision acceptée n'est pas réécrite : une nouvelle ADR la remplace. Les ADR de V2 restent consultables dans le dépôt GuetteGui_V2 ; celles qui sont remplacées sont indiquées.

| ADR | Sujet | Statut | Remplace (V2) |
| --- | ----- | ------ | ------------- |
| [0001](0001-monolithe-modulaire.md) | Monolithe modulaire NestJS + PWA Angular dans Nx | accepté | V2-0001 |
| [0002](0002-postgresql-prisma.md) | PostgreSQL + Prisma | accepté | V2-0001 (MongoDB) |
| [0003](0003-rest-plutot-que-graphql.md) | REST + OpenAPI plutôt que GraphQL | accepté | — |
| [0004](0004-auth-integree-multi-elevage.md) | Authentification intégrée, multi-élevage par adhésion | accepté | V2-0002 |
| [0005](0005-autorisations-casl.md) | Autorisations CASL, trois rôles fixes | accepté | — |
| [0006](0006-couveuse-continue-lots-hebdo.md) | Couveuse en remplissage continu, lots d'œufs de durée paramétrable | accepté | V2-0004 (en partie) |
| [0007](0007-hors-ligne-outbox.md) | Hors ligne : outbox IndexedDB, UUID v7 client, idempotence | accepté | V2-0003 |
| [0008](0008-previsions-regles-avant-ia.md) | Prévisions par règles avant l'IA ; santé : aide, jamais prescription | accepté | reprend V2-0005 |
| [0009](0009-contrats-et-domaine-partages.md) | Contrats Zod et règles pures partagés front/back | accepté | — |
| [0010](0010-races-et-methode-en-parametres.md) | Races libres et méthode de l'éleveur en paramètres | accepté | — |
| [0011](0011-tracabilite-visible.md) | Qui a fait quoi : traçabilité visible dans toutes les vues | accepté | — |
| [0012](0012-localisation-parametrable.md) | Localisation paramétrable : Sénégal par défaut | accepté | — |
| [0013](0013-assistant-vocal.md) | Assistant vocal : règles pour comprendre, modèles Hugging Face pour écouter et parler | accepté | — |
| [0014](0014-abonnements-par-elevage.md) | Abonnement par élevage, renouvelé à la main ; tableau de bord local | accepté | — |
| [0015](0015-boutique-en-ligne.md) | Boutique en ligne : une place de marché dans la même API, un site à part sous `/marche/` | remplacé en partie | 0016 |
| [0016](0016-site-d-annonces.md) | Site d'annonces sans compte, payé à la durée, paiement confirmé à la main | accepté | — |
