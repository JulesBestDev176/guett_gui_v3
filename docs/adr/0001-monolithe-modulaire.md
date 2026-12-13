# ADR 0001 — Monolithe modulaire NestJS + PWA Angular dans Nx

**Statut :** accepté (12/12/2026).

## Contexte
V2 reprenait l'architecture Gympass : React, BFF, onze services NestJS, MongoDB par service, Redpanda, Keycloak, Dragonfly. Pour quelques associés et un besoin urgent, ce coût (infrastructure, cohérence éventuelle entre services, temps de développement) est disproportionné. Le porteur demande Angular + NestJS en PWA mobile-first. Les opérations clés (charger une couveuse, sortir des poussins vers un lot, livrer une commande) touchent plusieurs contextes et doivent être **atomiques**.

## Décision
1. Monorepo **Nx** : `apps/web` (Angular PWA), `apps/api` (NestJS), `libs/domain`, `libs/contracts`.
2. API en **monolithe modulaire** : un module NestJS par contexte (identity, farm, referential, flock, hatchery, sales, finance, inventory, health, planning, alerts, files, sync), structure hexagonale légère par module (`api/application/domain/infrastructure/events`).
3. Communication entre modules : façade publique exportée **ou** événement in-process ; jamais d'accès direct aux tables d'un autre module (règle de lint + revue).
4. Transactions multi-modules via `@nestjs-cls/transactional` sur Prisma.

## Conséquences
- Un seul déploiement, une seule base, cohérence forte, développement beaucoup plus rapide.
- Les frontières de modules permettent d'extraire un service plus tard (ex. si l'app devient un SaaS pour d'autres éleveurs).
- Le code V2 (React) n'est pas réutilisé ; ses règles métier, son design system et sa marque le sont.
