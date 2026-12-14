# E-mails d’identité avec Resend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Envoyer les invitations et les liens de récupération par Resend, achever la réinitialisation sécurisée du mot de passe et améliorer les formulaires d’identité.

**Architecture:** Ajouter un module d’e-mail NestJS avec fournisseur Resend injectable, payloads chiffrés et boîte d’envoi persistante PostgreSQL traitée en arrière-plan. Les services d’identité créent les demandes d’e-mail dans la même transaction que leurs jetons ; le web conserve le partage manuel et ajoute les contrôles de formulaire demandés.

**Tech Stack:** Nx, NestJS, Prisma, PostgreSQL, Angular, Zod, Resend, AES-256-GCM, Vitest, Playwright.

**Spec:** [2026-12-13-identite-emails-resend-design.md](../specs/2026-12-13-identite-emails-resend-design.md)

## Global Constraints

- Utiliser Resend pour les e-mails d’invitation et de récupération ; aucun secret réel dans le dépôt.
- La récupération automatique est réservée aux comptes associés à une adresse e-mail ; la réponse reste générique.
- Les invitations conservent leur expiration de 72 heures et leur lien manuel partageable.
- Les liens de récupération expirent après 30 minutes et ne servent qu’une fois.
- Hacher les mots de passe avec Argon2id ; révoquer les jetons de rafraîchissement après réinitialisation.
- Chiffrer les payloads d’e-mail contenant un jeton avec AES-256-GCM et une clé d’environnement de 32 octets encodée en base64.
- Lire l’heure via le `Clock` du projet pour les expirations, verrous, reprises et horodatages.
- Conserver le sélecteur alimenté par `/countries` et ses sept profils existants (SN, CI, ML, BF, GN, CM, FR) ; ne pas créer une liste parallèle ni ajouter/supprimer de pays.
- Code en anglais ; interface et documentation en français ; respecter C-A-3/4/5/12/13 et C-F-5/6/10.
- Suivre T0.10, T0.15 et T0.19 de `docs/plan/TASKS.md`, ainsi que SEC-2/3/4/5/11.
- Ne faire aucun appel Resend réel dans les tests.

---

## Carte des fichiers

| Fichier | Responsabilité |
| --- | --- |
| `package.json`, `package-lock.json` | Dépendances `resend`, ESLint et configurations Angular/Nx. |
| `nx.json`, `eslint.config.mjs` | Plugin Nx ESLint et configuration flat partagée TypeScript/Angular/template. |
| `.env.example`, `apps/api/src/config.ts` | Configuration et validation des paramètres Resend et du chiffrement. |
| `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/` | Boîte d’envoi persistante, états, relations invitation et index de traitement. |
| `apps/api/src/modules/email/` | Module e-mail, contrats du fournisseur, chiffrement, templates, mise en file, worker et adaptateur Resend. |
| `apps/api/src/modules/identity/identity.module.ts` | Injection du service outbox dans les cas d’usage d’identité. |
| `apps/api/src/modules/identity/api/auth.controller.ts` | Routes publiques de demande et de validation de réinitialisation. |
| `apps/api/src/modules/identity/application/auth.service.ts` | Mise en file des demandes, validation du jeton, hash du mot de passe, révocation des sessions. |
| `apps/api/src/modules/identity/api/farm.controller.ts`, `application/farm.service.ts` | Entrée d’e-mail facultative et statut d’envoi des invitations. |
| `libs/contracts/src/lib/farm.ts` | Schémas stricts et types d’invitation. |
| `apps/api/test/identity.spec.ts`, nouveaux tests `apps/api/test/email-*.spec.ts` | Couverture PostgreSQL des règles d’identité, templates, chiffrement et envois simulés. |
| `apps/web/src/app/features/auth/pages/{register,invitation,forgot,reset-password}.ts`, `apps/web/src/app/core/i18n/fr.json` | Formulaires d’identité et libellés français Transloco. |
| `apps/web/src/app/features/settings/pages/members.ts` | Saisie de l’adresse, états d’envoi, partage manuel conservé. |
| `apps/web/src/app/app.routes.ts` | Route publique de réinitialisation. |
| `apps/web/src/app/core/mock/routes-core.ts` | Comportement cohérent avec le mode démo. |
| `apps/web-e2e/src-api/identity.spec.ts` | Vérification mobile des parcours d’identité via fournisseur simulé. |
| `docs/architecture/04-securite.md`, `docs/fonctionnel/03-fonctionnalites.md`, `docs/fonctionnel/04-use-cases.md`, `docs/fonctionnel/GLOSSAIRE.md`, `docs/qualite/STRATEGIE-DE-TESTS.md`, `docs/exploitation/DEPLOIEMENT.md`, `apps/api/README.md`, `docs/plan/TASKS.md` | Règles de récupération, invitation, tests, pays supportés, glossaire et démarrage/configuration e-mail. |

---

### Task 0: Configurer ESLint flat et les cibles Nx

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `nx.json`
- Modify: `.vscode/extensions.json`
- Create: `eslint.config.mjs`

- [ ] **Step 1: Initialiser le plugin ESLint Nx**

Avant de créer `eslint.config.mjs`, lancer le générateur réellement fourni par `@nx/eslint` :

```powershell
npx nx g @nx/eslint:init
```

Expected: Nx enregistre `@nx/eslint/plugin` et ajoute les dépendances `@nx/eslint`/`eslint`. Ne pas utiliser `@nx/eslint:configuration` : ce générateur n’existe pas.

- [ ] **Step 2: Installer les configurations Angular compatibles**

Après la modification du manifeste par le générateur, exécuter :

```powershell
npm install -D @eslint/js@^10 eslint@^10 angular-eslint@^22.8.0 typescript-eslint@^8
```

Expected: Angular ESLint 22 est aligné sur Angular 22 et ESLint 10, version maintenue ; le lockfile est à jour.

- [ ] **Step 3: Créer la configuration flat partagée**

Dans `eslint.config.mjs`, composer avec `typescript-eslint.config()` les recommandations `@eslint/js` et `typescript-eslint` pour les fichiers TypeScript du workspace ; réserver les règles et le processor `angular-eslint` aux fichiers sous `apps/web`, et appliquer les recommandations de templates Angular et d’accessibilité à ses fichiers HTML. Ignorer les sorties générées (`dist`, couverture et résultats e2e). Ne pas activer de règles typées coûteuses ni de règles de formatage. Les infractions déjà présentes dans le code (dont usages `any` des tests API et règles d’accessibilité relevées) restent visibles en avertissement, sans modifier des comportements hors périmètre ; les nouvelles erreurs restent bloquantes.

Le plugin Nx utilise cette configuration racine pour inférer une cible `lint` sur chaque projet, sans créer de configurations ou de cibles répétées dans les cinq `project.json`.

- [ ] **Step 4: Vérifier les cibles et le lint des cinq projets**

Run :

```powershell
npx nx run-many -t lint --projects=contracts,domain,api,web,web-e2e
```

Expected: les cinq cibles sont inférées et la commande passe ; les avertissements résiduels de la base existante restent visibles et sont consignés, sans être annoncés comme une absence totale d’infractions.

- [ ] **Step 5: Commit**

```powershell
git add package.json package-lock.json nx.json .vscode/extensions.json eslint.config.mjs
git commit -m "chore: configurer ESLint dans Nx" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 1: Configurer les secrets e-mail et le chiffrement des payloads

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `apps/api/package.json`
- Modify: `apps/api/src/config.ts`
- Modify: `.env.example`
- Modify: `apps/api/test/global-setup.ts`
- Create: `apps/api/src/modules/email/infrastructure/email-payload-crypto.ts`
- Create: `apps/api/test/config.spec.ts`
- Create: `apps/api/test/email-payload-crypto.spec.ts`

**Interfaces:**
- Produces `encryptEmailPayload<T>(value: T, key: Buffer): EncryptedEmailPayload`.
- Produces `decryptEmailPayload<T>(payload: EncryptedEmailPayload, key: Buffer): T`.
- `EncryptedEmailPayload` contains base64 `iv`, `ciphertext` and `authTag`.

- [ ] **Step 1: Écrire les tests de chiffrement**

Ajouter dans `apps/api/test/email-payload-crypto.spec.ts` :

```ts
describe('email payload encryption', () => {
  const key = Buffer.alloc(32, 7);

  it('round-trips JSON through AES-256-GCM', () => {
    const value = { to: 'awa@example.test', token: 'one-time-token' };
    expect(decryptEmailPayload(encryptEmailPayload(value, key), key)).toEqual(value);
  });

  it('rejects a payload authenticated with another key', () => {
    const payload = encryptEmailPayload({ token: 'secret' }, key);
    expect(() => decryptEmailPayload(payload, Buffer.alloc(32, 8))).toThrow();
  });
});
```

Dans `apps/api/test/config.spec.ts`, utiliser `resetConfigForTests()` entre les cas et vérifier que les variables e-mail valides sont transformées en Buffer de 32 octets, qu’une clé malformée ou de 31 octets est refusée, et que toute variable obligatoire absente fait échouer `loadConfig()`.

- [ ] **Step 2: Vérifier l’échec initial**

Run depuis la racine :

```powershell
Set-Location apps/api
npx vitest run --config vitest.config.mts test/email-payload-crypto.spec.ts
npx vitest run --config vitest.config.mts test/config.spec.ts
```

Expected: FAIL car le module de chiffrement n’existe pas et la configuration n’impose pas encore les variables e-mail.

- [ ] **Step 3: Implémenter le chiffrement authentifié**

Créer `email-payload-crypto.ts` avec `createCipheriv`/`createDecipheriv` et `aes-256-gcm`. Sérialiser la valeur avec `JSON.stringify`, générer un IV aléatoire de 12 octets, puis stocker `cipher.getAuthTag()`. À la lecture, décoder les champs base64, définir le tag avant `final()`, puis parser le JSON. Refuser toute clé dont la longueur n’est pas 32 octets.

- [ ] **Step 4: Installer Resend et valider sa configuration**

Ajouter `resend` aux dépendances runtime du workspace et d’`apps/api` via npm ; dans `global-setup.ts`, fournir à l’API de test une clé Resend factice, une adresse de test et une clé AES de 32 octets déterministe. Compléter `loadConfig()` avec :

```powershell
npm install resend@^6.44.0
npm pkg set "dependencies.resend=^6.44.0" --prefix apps/api
```

```ts
RESEND_API_KEY: z.string().min(1),
EMAIL_FROM: z.string().email(),
EMAIL_OUTBOX_ENCRYPTION_KEY: z.string().min(1)
  .refine((value) => {
    const key = Buffer.from(value, 'base64');
    return key.length === 32 && key.toString('base64') === value;
  }, 'EMAIL_OUTBOX_ENCRYPTION_KEY doit être une clé base64 canonique de 32 octets')
  .transform((value) => Buffer.from(value, 'base64')),
```

Ajouter dans `.env.example` les trois noms de variables, un commentaire pour créer une clé de 32 octets en base64 et aucune valeur de production.

- [ ] **Step 5: Relancer le test ciblé et vérifier**

Run :

```powershell
Set-Location apps/api
npx vitest run --config vitest.config.mts test/email-payload-crypto.spec.ts test/config.spec.ts
```

Expected: les deux suites ciblées PASS ; payload authentifié et config valides acceptés, clé/config invalides refusées. `npx nx build api` passe également.

- [ ] **Step 6: Commit**

```powershell
git add package.json package-lock.json apps/api/package.json .env.example apps/api/src/config.ts apps/api/src/modules/email/infrastructure/email-payload-crypto.ts apps/api/test/config.spec.ts apps/api/test/email-payload-crypto.spec.ts apps/api/test/global-setup.ts
git commit -m "feat: configurer le chiffrement des e-mails" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

### Task 2: Construire la boîte d’envoi persistante et le fournisseur Resend

**Files:**
- Modify: `tools/prisma/gen-schema.py` and regenerate `apps/api/prisma/schema.prisma`
- Create: migration Prisma `email_outbox`
- Modify: `docs/fonctionnel/GLOSSAIRE.md`
- Create: `apps/api/src/modules/email/email.module.ts`
- Modify: `apps/api/src/modules/identity/identity.module.ts`
- Create: `apps/api/src/modules/email/domain/email-provider.ts`
- Create: `apps/api/src/modules/email/application/email-outbox.service.ts`
- Create: `apps/api/src/modules/email/application/email-outbox.worker.ts`
- Create: `apps/api/src/modules/email/application/email-templates.ts`
- Create: `apps/api/src/modules/email/infrastructure/resend-email.provider.ts`
- Create: `apps/api/test/email-outbox.spec.ts`
- Create: `apps/api/test/email-templates.spec.ts`
- Create: `apps/api/test/resend-email.provider.spec.ts`
- Create: `apps/api/test/fakes/fake-email.provider.ts`
- Modify: `apps/api/test/global-setup.ts`

**Interfaces:**
- `EmailProvider.send(message: EmailMessage, idempotencyKey: string): Promise<{ providerId: string }>`; errors sont propagées au worker.
- `EmailOutboxService.enqueue(db: Db, input: EnqueueEmailInput): Promise<string>` où `EnqueueEmailInput` est une union discriminée pour invitation et demande de récupération.
- `EmailOutboxWorker.runOnce(): Promise<number>` traite un lot dû et renvoie le nombre de tâches examinées.
- `EmailMessage` contient `to`, `subject`, `text` et `html`.
- `renderInvitationEmail(input: { farmName: string; roleLabel: string; link: string }): Omit<EmailMessage, 'to'>`.
- `renderPasswordResetEmail(input: { link: string }): Omit<EmailMessage, 'to'>`.
- `EnqueueEmailInput` vaut `{ kind: 'INVITATION'; invitationId: string; to: string; farmName: string; roleLabel: string; link: string } | { kind: 'PASSWORD_RESET_REQUEST'; email: string }`.
- `EmailOutbox.kind` vaut `INVITATION | PASSWORD_RESET_REQUEST | PASSWORD_RESET`.
- États persistés : `PENDING`, `PROCESSING`, `SENT`, `FAILED`, `COMPLETED` (`COMPLETED` marque une demande de récupération traitée sans envoyer d’e-mail faute de compte correspondant).

- [x] **Step 1: Ajouter le modèle Prisma et son test d’insertion**

Ajouter « Boîte d’envoi / `EmailOutbox` » au glossaire avant le code. Définir les enums et le modèle dans `tools/prisma/gen-schema.py`, puis régénérer `schema.prisma`. Le modèle contient `id`, `kind` (`INVITATION | PASSWORD_RESET_REQUEST | PASSWORD_RESET`), `invitationId?`, `encryptedPayload`, `payloadIv`, `payloadAuthTag` (tous trois nullables), `status` (`PENDING | PROCESSING | SENT | FAILED | COMPLETED`), `attempts`, `nextAttemptAt`, `lockedUntil`, `sentAt`, `lastError`, `createdAt` et `updatedAt`. Ajouter une relation vers `Invitation` et un index couvrant état et prochaine tentative. Le payload complet reste chiffré.

Dans `apps/api/test/email-outbox.spec.ts`, créer une entrée via Prisma et vérifier qu’elle est en `PENDING`, possède un payload chiffré non nul et ne contient pas l’adresse en clair dans la colonne du payload.

- [x] **Step 2: Générer et vérifier la migration**

Run :

```powershell
Set-Location apps/api
python ../../tools/prisma/gen-schema.py
npx prisma migrate dev --name email_outbox
```

Expected: migration créée ; PostgreSQL contient la table et l’index. Vérifier le SQL généré avant de poursuivre.

- [x] **Step 3: Écrire le test du fournisseur Resend**

Dans `resend-email.provider.spec.ts`, créer un client `Resend('re_test')`, espionner `client.emails.send` pour retourner un identifiant simulé et tester qu’un appel transmet exactement `from`, `to`, `subject`, `text`, `html` et `{ idempotencyKey: 'outbox-uuid' }`, puis retourne le même `providerId`. Vérifier qu’aucun appel réseau réel n’est effectué. Le test doit échouer avant l’implémentation.

Run :

```powershell
npx vitest run --config apps/api/vitest.config.mts apps/api/test/resend-email.provider.spec.ts
```

Expected: FAIL car `ResendEmailProvider` n’existe pas.

- [x] **Step 4: Implémenter le contrat et l’adaptateur Resend**

Créer `domain/email-provider.ts` :

```ts
export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailProvider {
  send(message: EmailMessage, idempotencyKey: string): Promise<{ providerId: string }>;
}

export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');
```

Créer `infrastructure/resend-email.provider.ts` avec un constructeur `(client: Resend, from: string)`. Appeler `client.emails.send({ from, to: message.to, subject: message.subject, text: message.text, html: message.html }, { idempotencyKey })`. Retourner l’identifiant Resend ; si le SDK retourne une erreur, une absence d’identifiant ou rejette, propager au worker une erreur fournisseur expurgée. Ne jamais inclure le message HTML, le token ni l’adresse complète dans les logs. Relancer le test du Step 3 et vérifier sa réussite.

- [x] **Step 5: Tester les templates d’e-mail**

Dans `email-templates.spec.ts`, ajouter un test d’invitation avec `farmName: '<script>alert(1)</script>'`, un rôle et une URL contenant `&`; vérifier que le HTML contient `&lt;script&gt;`, ne contient aucun élément `script`, que le lien HTML échappe `&` en `&amp;`, et que la version texte contient le lien. Ajouter le même contrôle du contenu textuel pour le template de récupération. Créer ensuite `application/email-templates.ts` avec un rendu français HTML + texte et échapper chaque valeur dynamique injectée dans le HTML.

- [x] **Step 6: Tester la mise en file chiffrée**

Dans `email-outbox.spec.ts`, appeler `enqueue()` dans une transaction PostgreSQL avec une adresse et un lien factices. Vérifier que le texte en clair n’apparaît pas dans les colonnes persistées et que `decryptEmailPayload()` restitue le même message.

- [x] **Step 7: Implémenter la réservation concurrente et les transitions d’état**

Créer `EmailOutboxService` pour :

1. chiffrer les données avant insertion ;
2. réserver une tâche due avec un `updateMany` conditionné par son état et `nextAttemptAt <= Clock.now()`, ou reprendre un verrou `PROCESSING` expiré ; ne traiter une tâche que si une mise à jour conditionnelle a modifié exactement une ligne ;
3. augmenter les tentatives et établir `lockedUntil` avec le `Clock` ;
4. passer à `SENT` et effacer `encryptedPayload`, `payloadIv` et `payloadAuthTag` après acceptation Resend ;
5. en cas d’erreur d’envoi, remettre en file selon `min(30 secondes × 2^(attempts - 1), 15 minutes)` ou passer à `FAILED` après 5 tentatives ; conserver le payload uniquement pour une invitation échouée encore partageable, effacer celui d’une récupération échouée ; ne stocker qu’un code d’erreur expurgé, jamais le message d’exception brut ;
6. traiter `PASSWORD_RESET_REQUEST` en déchiffrant l’adresse, puis en recherchant le compte ; sans compte, marquer la tâche `COMPLETED` et effacer son payload, sinon créer le jeton et remplacer atomiquement le type et le payload par `PASSWORD_RESET` chiffré, remettre en `PENDING` et réinitialiser le compteur avant qu’un passage ultérieur l’envoie ;
7. envoyer `id` de l’outbox comme clé d’idempotence stable au fournisseur. Une tâche convertie n’est pas retraitée une seconde fois dans le même `runOnce()`.

- [x] **Step 8: Tester les erreurs et la concurrence**

Ajouter des tests avec `FakeEmailProvider` :

```ts
expect(await worker.runOnce()).toBe(1);
expect(fake.messages).toHaveLength(1);
expect(await prisma.emailOutbox.findUniqueOrThrow({ where: { id } })).toMatchObject({
  status: 'SENT',
  encryptedPayload: null,
});
```

Ajouter un test où `send()` rejette : la tâche reste réessayable, l’erreur stockée est expurgée, le contenu chiffré d’une invitation est conservé tandis que celui d’un e-mail de reset est effacé après échec final. Vérifier qu’une tâche `PROCESSING` dont `lockedUntil` est dépassé peut être reprise, que cinq tentatives mènent à `FAILED` et que deux appels concurrents ne réservent/envoient la même tâche qu’une fois.

- [x] **Step 9: Démarrer et arrêter le worker proprement**

Dans `email.module.ts`, fournir `EMAIL_PROVIDER` via une factory `new ResendEmailProvider(new Resend(loadConfig().RESEND_API_KEY), loadConfig().EMAIL_FROM)`, fournir `EmailOutboxService` et `EmailOutboxWorker`, puis exporter `EmailOutboxService`. Importer `EmailModule` dans `IdentityModule`, sans l’importer séparément dans `AppModule`. Le worker traite les tâches périodiquement, libère son timer lors de `onModuleDestroy` et journalise les échecs sans donnée personnelle. Désactiver le timer automatique lorsque `NODE_ENV === 'test'` ; `runOnce()` reste disponible aux tests avec `FakeEmailProvider`.

- [x] **Step 10: Configurer l’intégration de test**

Dans `global-setup.ts`, fournir à l’API de test une clé AES de 32 octets encodée en base64, `RESEND_API_KEY` factice et `EMAIL_FROM` de test. Implémenter `FakeEmailProvider` dans `test/fakes/fake-email.provider.ts` avec `messages`, `idempotencyKeys` et `failWith?: Error`; les tests l’injectent directement dans `EmailOutboxWorker`.

- [x] **Step 11: Vérifier migration, worker et typecheck**

Run :

```powershell
npx nx test api
npx nx run api:build
```

Expected: tests d’intégration et build API PASS, sans requête réseau vers Resend.

- [x] **Step 12: Commit**

```powershell
git add apps/api/prisma/schema.prisma apps/api/prisma/migrations apps/api/src/modules/email apps/api/src/modules/identity/identity.module.ts apps/api/test/email-outbox.spec.ts apps/api/test/email-templates.spec.ts apps/api/test/resend-email.provider.spec.ts apps/api/test/fakes/fake-email.provider.ts apps/api/test/global-setup.ts
git commit -m "feat: ajouter la boîte d’envoi Resend" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

### Task 3: Envoyer les invitations de collaborateurs

**Files:**
- Modify: `libs/contracts/src/lib/farm.ts`
- Modify: `apps/api/src/modules/identity/application/farm.service.ts`
- Modify: `apps/api/src/modules/identity/api/farm.controller.ts` seulement si le typage change
- Modify: `apps/web/src/app/features/settings/pages/members.ts`
- Modify: `apps/web/src/app/core/i18n/fr.json`
- Modify: `apps/web/src/app/core/mock/routes-core.ts`
- Modify: `apps/api/test/identity.spec.ts`

**Interfaces:**
- `inviteInput = { role: Role; email?: string }`, e-mail normalisé en minuscules.
- `InvitationDto.emailStatus` vaut `NOT_REQUESTED | PENDING | SENT | FAILED`.
- `Invitation.link` est nullable pour correspondre aux liens uniquement disponibles à la création ou après échec d’envoi.
- Le POST retourne toujours le lien manuel à la création ; le GET ne retourne le lien récupérable que lorsque l’e-mail a échoué et que l’invitation est encore valide.

- [ ] **Step 1: Tester l’invitation sans adresse**

Dans `identity.spec.ts`, créer une invitation sans `email`. Vérifier le lien, `emailStatus: 'NOT_REQUESTED'`, le rôle et la règle existante avec un nom de test contenant explicitement `R-M-3`.

- [ ] **Step 2: Tester l’invitation avec adresse**

Créer une invitation avec une adresse valide. Vérifier que l’invitation et une tâche chiffrée `INVITATION` sont créées dans la même transaction et que le statut est `PENDING`.

- [ ] **Step 3: Étendre le contrat**

Modifier `inviteInput` en Zod strict pour accepter un e-mail facultatif, trimé, minuscule et validé par `.email()`. Ajouter `emailStatus` au type `Invitation`, rendre son `link` nullable dans le contrat et aligner le DTO.

- [ ] **Step 4: Mettre en file depuis la transaction d’invitation**

Étendre `FarmService.invite()` afin de chiffrer destinataire, nom de l’élevage, rôle et URL d’invitation dans le payload, puis insérer l’outbox avec le même `Db` transactionnel. Sans adresse, ne pas créer de tâche e-mail.

- [ ] **Step 5: Renvoyer le statut dans la liste**

Étendre `FarmService.invitations()` pour associer la dernière tâche e-mail à chaque invitation et produire `NOT_REQUESTED`, `PENDING`, `SENT` ou `FAILED`. Pour une tâche en échec, déchiffrer et renvoyer le lien uniquement à l’administrateur autorisé, uniquement si l’invitation n’est ni utilisée ni expirée.

- [ ] **Step 6: Ajouter le formulaire e-mail dans l’écran Membres**

Dans `members.ts`, ajouter un champ e-mail facultatif à l’étape de création, transmettre `{ role, email? }`, afficher le statut traduit en français, puis conserver les boutons Copier et WhatsApp pour chaque lien utilisable.

- [ ] **Step 7: Garder le mode démo cohérent**

Adapter `routes-core.ts` pour accepter l’e-mail facultatif, retourner les quatre états attendus et ne casser ni la création ni le partage du lien en mode démo.

- [ ] **Step 8: Tester les états d’envoi**

Avec `FakeEmailProvider`, vérifier que l’envoi réussi passe à `SENT` et efface le payload ; vérifier qu’un échec final passe à `FAILED` et que l’admin peut toujours récupérer/copier le lien valide. Ajouter un test qui confirme que les non-admins ne peuvent pas lire les invitations ni le lien.

- [ ] **Step 9: Vérifier API et web**

Run :

```powershell
npx nx test api
npx nx run web:typecheck
```

Expected: tests API PASS, types du contrat et de l’écran Membres compilent.

- [ ] **Step 10: Commit**

```powershell
git add libs/contracts/src/lib/farm.ts apps/api/src/modules/identity/application/farm.service.ts apps/web/src/app/features/settings/pages/members.ts apps/web/src/app/core/i18n/fr.json apps/web/src/app/core/mock/routes-core.ts apps/api/test/identity.spec.ts
git commit -m "feat: envoyer les invitations par e-mail" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

### Task 4: Terminer la récupération et la réinitialisation du mot de passe

**Files:**
- Modify: `libs/contracts/src/lib/farm.ts`
- Modify: `apps/api/src/modules/identity/api/auth.controller.ts`
- Modify: `apps/api/src/modules/identity/application/auth.service.ts`
- Modify: `apps/api/src/modules/email/application/email-outbox.worker.ts`
- Modify: `libs/contracts/src/lib/common.ts`
- Modify: `apps/api/test/identity.spec.ts`
- Modify: `apps/api/test/email-outbox.spec.ts`

**Interfaces:**
- `forgotPasswordInput` normalise un e-mail avec trim/minuscules ; sa réponse contractuelle est `{ sent: true }`.
- `resetPasswordInput` est `{ token: string; password: string }` ; sa réponse contractuelle est `{ reset: true }`.
- `AuthService.requestPasswordReset(email: string): Promise<{ sent: true }>` met toujours en file une tâche générique, sans rechercher le compte dans le chemin HTTP.
- `AuthService.resetPassword(input: { token: string; password: string }): Promise<{ reset: true }>` consomme le jeton et révoque les sessions.

- [ ] **Step 1: Tester que toutes les demandes sont mises en file**

Ajouter un test API qui envoie une adresse existante puis une adresse inconnue. Vérifier dans les deux cas le même statut HTTP et le même corps `{ sent: true }`, et vérifier qu’une tâche chiffrée `PASSWORD_RESET_REQUEST` est insérée dans les deux cas.

- [ ] **Step 2: Transformer le traitement générique en e-mail**

Étendre le worker : déchiffrer l’adresse en mémoire, rechercher le compte par e-mail normalisé, marquer la tâche terminée sans e-mail si aucun compte n’existe ; sinon créer un token aléatoire, ne stocker que son SHA-256 dans `PasswordReset`, définir `expiresAt` à 30 minutes, puis transformer le payload en e-mail de récupération chiffré.

- [ ] **Step 3: Tester absence d’énumération et contenu du mail**

Avec `FakeEmailProvider`, appeler `runOnce()` pour convertir les demandes en e-mails, puis un second passage pour envoyer le message résultant. Pour un compte existant et une adresse inconnue, vérifier qu’un seul e-mail est envoyé, qu’il contient `/reinitialiser-mot-de-passe?token=`, que le token stocké dans `PasswordReset` est uniquement son SHA-256, que la tâche inconnue est `COMPLETED`, et que ni le token ni l’adresse ne sont écrits dans les logs ou dans le payload après livraison. Comparer les temps de réponse HTTP connus/inconnus sur des appels répétés ; la différence des médianes doit rester ≤ 50 ms (SEC-4).

- [ ] **Step 4: Ajouter les contrats stricts de récupération**

Dans `libs/contracts/src/lib/farm.ts`, définir et exporter `forgotPasswordInput` (`email: z.string().trim().toLowerCase().email()`) et sa réponse littérale `{ sent: true }`, puis `resetPasswordInput` (`token` entre 20 et 200 caractères, `password` entre 8 et 200) et sa réponse littérale `{ reset: true }`, tous en `.strict()`. Ajouter `PASSWORD_RESET_INVALID` à `ERROR_CODES` dans `common.ts`. Dans `auth.controller.ts`, supprimer le schéma inline `forgotInput` et utiliser ces contrats via `ZodPipe`; ajouter `POST /auth/reset-password` avec `@Public()`, profil de throttling auth configuré, `@HttpCode(200)` et clé d’idempotence obligatoire selon l’intercepteur existant.

- [ ] **Step 5: Implémenter la consommation conditionnelle du jeton**

Dans `AuthService.resetPassword()`, chercher le hash du token et vérifier expiration/usage, hacher le mot de passe avec les mêmes options Argon2id que l’inscription, puis dans une transaction utiliser une écriture conditionnelle `updateMany` sur `usedAt: null` et `expiresAt > now`. Un résultat différent de 1 est refusé. Marquer les autres jetons actifs comme utilisés et révoquer tous les `RefreshToken` actifs du compte.

- [ ] **Step 6: Tester les cas de jeton**

Ajouter des tests PostgreSQL où l’API reçoit :

```ts
expect((await client.post('/auth/reset-password', validBody)).status).toBe(200);
expect((await client.post('/auth/reset-password', validBody)).status).toBe(410);
expect((await client.post('/auth/reset-password', expiredBody)).status).toBe(410);
```

Après succès, vérifier que l’ancien mot de passe ne permet plus la connexion, que le nouveau le permet et que l’ancien refresh cookie ne peut plus être utilisé.

- [ ] **Step 7: Vérifier la clé d’idempotence et les limites**

Tester qu’un POST valide avec `Idempotency-Key` est rejouable sans deuxième mutation, et que la route applique la limite d’authentification configurée. Ne jamais renvoyer l’adresse, le token ou le statut de compte dans les erreurs.

- [ ] **Step 8: Exécuter les tests ciblés**

Run :

```powershell
npx nx test api
```

Expected: intégration PostgreSQL PASS, demandes connues/inconnues indiscernables côté réponse, jetons consommés une seule fois.

- [ ] **Step 9: Commit**

```powershell
git add libs/contracts/src/lib/common.ts libs/contracts/src/lib/farm.ts apps/api/src/modules/identity/api/auth.controller.ts apps/api/src/modules/identity/application/auth.service.ts apps/api/src/modules/email/application/email-outbox.worker.ts apps/api/test/identity.spec.ts apps/api/test/email-outbox.spec.ts
git commit -m "feat: réinitialiser le mot de passe par e-mail" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

### Task 5: Adapter les écrans d’identité et leurs parcours mobiles

**Files:**
- Modify: `apps/web/src/app/features/auth/pages/register.ts`
- Modify: `apps/web/src/app/features/auth/pages/invitation.ts`
- Modify: `apps/web/src/app/features/auth/pages/forgot.ts`
- Create: `apps/web/src/app/features/auth/pages/reset-password.ts`
- Modify: `apps/web/src/app/core/i18n/fr.json`
- Modify: `apps/web/src/app/app.routes.ts`
- Modify: `apps/web/src/app/core/mock/routes-core.ts`
- Create: `apps/web-e2e/src-api/identity.spec.ts`

**Interfaces:**
- Route de réinitialisation : `/reinitialiser-mot-de-passe?token=<token>`.
- Le formulaire d’inscription envoie `registerInput` sans `passwordConfirmation`.
- Le formulaire d’invitation envoie `acceptInvitationInput` sans `passwordConfirmation`.
- La page de récupération transmet `{ email }`, puis affiche le message générique prévu.

- [ ] **Step 1: Ajouter l’e2e mobile d’inscription avant l’implémentation**

Dans `identity.spec.ts`, configurer une page mobile 390 × 844 et couvrir le formulaire d’inscription : après saisie d’un mot de passe valide, le bouton reste désactivé tant que la confirmation manque, une confirmation différente n’appelle pas `/auth/register`, et les deux boutons indépendants afficher/masquer changent le type de leur champ respectif.

- [ ] **Step 2: Vérifier l’échec du test**

Run depuis la racine :

```powershell
npx playwright test -c apps/web-e2e/playwright.api.config.mts apps/web-e2e/src-api/identity.spec.ts
```

Expected: le scénario de confirmation échoue sur l’interface actuelle.

- [ ] **Step 3: Ajouter confirmation et visibilité à l’inscription**

Dans `register.ts`, ajouter `passwordConfirmation` et deux signaux `showPassword`/`showPasswordConfirmation`, chacun piloté par un bouton natif accessible « Afficher le mot de passe »/« Masquer le mot de passe ». Afficher un message sous la confirmation si les valeurs diffèrent. Comparer les valeurs avant `registerInput.safeParse()` et ne jamais envoyer la confirmation à l’API. Ajouter les libellés via des clés Transloco dans `fr.json`.

- [ ] **Step 4: Afficher un exemple international selon le pays**

Utiliser `parsePhoneNumberFromString(phoneExample, countryCode)?.formatInternational()` depuis `libphonenumber-js` déjà présent. Mettre à jour le placeholder à chaque changement de pays ; si aucun profil n’est chargé, laisser le placeholder vide. Ne pas ajouter de contrôle préfixe ni modifier le numéro réellement saisi.

- [ ] **Step 5: Ajouter la confirmation au formulaire d’acceptation**

Dans `invitation.ts`, ajouter les deux contrôles indépendants afficher/masquer et la confirmation de mot de passe. Refuser localement les valeurs différentes et afficher l’erreur sous les champs ; le corps de `/invitations/accept` ne contient que `acceptInvitationInput`. Ajouter les libellés et erreurs via Transloco dans `fr.json`.

- [ ] **Step 6: Rendre la récupération explicitement e-mail**

Dans `forgot.ts`, remplacer le champ « Téléphone ou e-mail » par une adresse e-mail, transmettre `{ email }` à `/auth/forgot-password`, afficher la même confirmation pour toute adresse valide et afficher une erreur réseau explicite si la requête échoue au lieu d’avaler l’erreur. Ajouter les libellés via Transloco dans `fr.json`.

- [ ] **Step 7: Créer la page de réinitialisation**

Créer `reset-password.ts` avec `AuthFrame`, lecture du paramètre `token`, deux champs avec contrôles indépendants d’affichage/masquage et confirmation. Si le paramètre est absent, afficher directement l’état « Lien invalide ou expiré » sans requête. Le bouton appelle `POST /auth/reset-password`; en succès, afficher un état clair et un lien vers `/connexion`; en cas de jeton refusé, afficher le même message avec action pour retourner à la connexion. Ajouter les libellés et erreurs via Transloco dans `fr.json`.

- [ ] **Step 8: Enregistrer la route**

Dans `app.routes.ts`, ajouter `reinitialiser-mot-de-passe` comme route publique, sans `guestGuard` qui redirigerait les utilisateurs connectés avant la consommation du jeton.

- [ ] **Step 9: Compléter le mode démo**

Adapter `routes-core.ts` pour fournir une réponse générique à `/auth/forgot-password` et accepter `/auth/reset-password` sans exposer de vraie fonction e-mail. La page conserve les mêmes validations et retours visuels en mode démo.

- [ ] **Step 10: Compléter et exécuter les tests mobiles**

Dans `identity.spec.ts`, sur inscription, invitation et réinitialisation, cliquer chaque contrôle afficher/masquer et vérifier le type de son champ indépendamment ; vérifier aussi que les confirmations différentes sont refusées sans appel API. Changer le pays d’inscription de Sénégal à France et vérifier que le placeholder passe de `+221…` à `+33…` sans modifier la valeur saisie. Vérifier également :

Vérifier que le sélecteur présente tous les profils renvoyés par `/countries` (les sept profils actuellement supportés : SN, CI, ML, BF, GN, CM et FR) et que le changement de pays actualise le placeholder sans effacer/modifier le numéro déjà saisi. Le test doit s’appuyer sur les profils retournés, pas maintenir une seconde liste codée en dur.

```ts
await expect(page.getByLabel('Mot de passe', { exact: true })).toHaveAttribute('type', 'password');
await expect(page.getByLabel('Confirmer le mot de passe', { exact: true })).toHaveAttribute('type', 'password');
await expect(page.getByLabel('Téléphone ou e-mail', { exact: true })).toHaveAttribute('placeholder', /\+\d+/);
```

Ajouter les scénarios réinitialisation valide/erreur via réponses HTTP interceptées, vérifier que les erreurs UI n’affichent pas le token, couvrir l’invitation avec mot de passe confirmé et vérifier que l’échec réseau de récupération est explicitement affiché. Vérifier l’absence de débordement à 390 × 844.

- [ ] **Step 11: Vérifier les types, l’e2e et le build web**

Run :

```powershell
npx nx run web:typecheck
npx playwright test -c apps/web-e2e/playwright.api.config.mts apps/web-e2e/src-api/identity.spec.ts
npx nx build web
```

Expected: typecheck, parcours mobile ciblé et build web PASS.

- [ ] **Step 12: Commit**

```powershell
git add apps/web/src/app/features/auth/pages/register.ts apps/web/src/app/features/auth/pages/invitation.ts apps/web/src/app/features/auth/pages/forgot.ts apps/web/src/app/features/auth/pages/reset-password.ts apps/web/src/app/core/i18n/fr.json apps/web/src/app/app.routes.ts apps/web/src/app/core/mock/routes-core.ts apps/web-e2e/src-api/identity.spec.ts
git commit -m "feat: sécuriser les formulaires d’identité" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

### Task 6: Mettre à jour les règles documentaires et valider l’ensemble

**Files:**
- Modify: `docs/architecture/04-securite.md`
- Modify: `docs/fonctionnel/03-fonctionnalites.md`
- Modify: `docs/fonctionnel/04-use-cases.md`
- Modify: `docs/qualite/STRATEGIE-DE-TESTS.md`
- Modify: `docs/exploitation/DEPLOIEMENT.md`
- Modify: `apps/api/README.md`
- Modify: `docs/plan/TASKS.md`
- Modify: `.env.example`

- [ ] **Step 1: Mettre à jour la règle de récupération**

Dans `04-securite.md`, remplacer la promesse de lien généré par un administrateur pour les comptes téléphone seuls par la règle validée : récupération automatique par e-mail uniquement, 30 minutes, usage unique ; réponse générique pour limiter l’énumération.

- [ ] **Step 2: Mettre à jour les fonctionnalités et UC-02**

Préciser que l’invitation peut être envoyée par e-mail si une adresse est fournie et que le lien WhatsApp/manuellement reste disponible. Ajouter à la fonctionnalité de récupération le comportement e-mail-only ainsi que le formulaire de confirmation du nouveau mot de passe.

- [ ] **Step 3: Aligner le référentiel de pays documenté**

Dans T0.6 de `TASKS.md`, compléter la liste existante avec les profils déjà présents en seed et en mock, afin qu’elle reflète exactement les sept pays supportés (SN, CI, ML, BF, GN, CM, FR). Ne pas ajouter ni supprimer de profil.

- [ ] **Step 4: Documenter les variables sans secret**

Décrire dans `.env.example`, `apps/api/README.md` et `docs/exploitation/DEPLOIEMENT.md` les étapes pour renseigner `RESEND_API_KEY`, `EMAIL_FROM` et `EMAIL_OUTBOX_ENCRYPTION_KEY`, la génération de cette clé, le domaine expéditeur vérifié Resend et `PUBLIC_APP_URL` dans l’environnement de déploiement. Ne jamais inclure une vraie clé ni une valeur active.

- [ ] **Step 5: Mettre à jour la stratégie de tests**

Dans `STRATEGIE-DE-TESTS.md`, compléter `api/auth.int` avec l’absence d’énumération, les jetons reset valides/expirés/réutilisés et la révocation des sessions ; ajouter une suite d’intégration de l’outbox avec verrouillage concurrent, reprises et échec final sans fuite de données ; ajouter le parcours mobile de confirmation, visibilité, invitation et récupération/réinitialisation. Préciser PostgreSQL réel et Resend simulé.

- [ ] **Step 6: Rechercher les anciennes règles contradictoires**

Run :

```powershell
rg -n "compte téléphone seul|réinitialisation par l.admin|récupération par téléphone" docs apps/api/README.md
```

Expected: aucun résultat ; aucun document de référence ne promet une récupération par l’admin ou par téléphone.

- [ ] **Step 7: Exécuter la vérification finale**

Run :

```powershell
npx nx run-many -t lint --projects=contracts,domain,api,web,web-e2e
npx nx test api
npx vitest run --config libs/contracts/vitest.config.mts
npx nx run web:typecheck
npx nx build api
npx nx build web
npx playwright test -c apps/web-e2e/playwright.api.config.mts apps/web-e2e/src-api/identity.spec.ts
```

Expected: toutes les commandes ciblées passent ; tests d’intégration utilisent PostgreSQL/Testcontainers et faux fournisseur e-mail, sans appels à Resend. La suite unitaire web n’a actuellement aucun fichier de test et sa cible peut échouer avant l’exécution ; consigner cette limite préexistante et s’appuyer sur l’e2e mobile ciblé, sans prétendre que des tests unitaires web ont passé.

Avant le commit, consulter `docs/qualite/CHECKLISTS.md` et vérifier chaque critère applicable. Ne pas cocher T0.10, T0.15, T0.19 ni T0.V tant que leurs tâches/lot S0 complets ne sont pas terminés par ce travail.

- [ ] **Step 8: Commit**

```powershell
git add docs/architecture/04-securite.md docs/fonctionnel/03-fonctionnalites.md docs/fonctionnel/04-use-cases.md docs/qualite/STRATEGIE-DE-TESTS.md docs/exploitation/DEPLOIEMENT.md apps/api/README.md .env.example
git commit -m "docs: documenter les e-mails d’identité" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

## Revue de couverture de la spécification

| Exigence de la conception | Tâche |
| --- | --- |
| Resend, variables d’environnement et secrets | 1, 2, 6 |
| Boîte d’envoi chiffrée, reprises et statut d’échec | 1, 2, 3 |
| Invitation e-mail facultative et partage manuel conservé | 3, 5 |
| Réponse générique de récupération sans recherche HTTP | 4 |
| Jeton 30 minutes, atomique, à usage unique ; sessions révoquées | 4 |
| Confirmation/visibilité sur inscription, invitation et reset | 5 |
| Placeholder téléphonique international lié au pays | 5 |
| Configuration ESLint flat et cibles Nx sur les cinq projets | 0 |
| T0.10 inscription/récupération, T0.15 invitations, T0.19 formulaires d’identité | 3, 4, 5 |
| Documentation et tests mobile/API | 2 à 6 |
