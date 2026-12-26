# Tableau de bord Ngunu gui

Application Angular réservée à l'administrateur de la plateforme : abonnements, tarifs, renouvellements (ADR 0014).
Elle **n'est pas mise en ligne** : elle se lance sur votre ordinateur et parle à l'API déployée.

1. Sur le serveur, dans les variables du service API : `PLATFORM_ADMINS=` suivi de l'e-mail ou du numéro (`+221…`) avec lequel vous vous connectez déjà à Ngunu gui. Redémarrer l'API.
2. Sur l'ordinateur, une seule fois : `npm ci`, puis copier `apps/admin/.env.example` en `apps/admin/.env.local` et y mettre l’adresse de Ngunu gui en ligne (l’API y répond sous `/api`).
3. Lancer `npm run admin`, puis ouvrir <http://localhost:4300>. Utiliser Chrome, Edge ou Firefox.
