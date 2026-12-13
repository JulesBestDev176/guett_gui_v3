# Conception — e-mails d’identité avec Resend

**Date :** 13/12/2026  
**Statut :** conception prête, en attente de revue utilisateur  
**Périmètre :** invitations de collaborateurs, récupération du mot de passe et formulaires d’identité

## Contexte et exigences

Le backend sait créer des invitations et des jetons de récupération, mais n’envoie pas encore d’e-mail et ne permet pas de consommer un jeton de récupération. L’invitation est aujourd’hui partagée manuellement par lien. L’inscription accepte un téléphone ou un e-mail, mais n’affiche qu’un exemple local de téléphone et ne permet ni de confirmer ni d’afficher le mot de passe.

La conception suit notamment UC-01/UC-02, R-M-3, SEC-2/SEC-4, C-A-3/4/5/12/13 et C-F-5/6/10, ainsi que l’architecture d’authentification.

## Décisions validées

- Utiliser Resend pour les e-mails d’invitation et de récupération.
- Une invitation peut avoir une adresse e-mail facultative. Si elle est fournie, un e-mail est envoyé ; le lien reste affiché, copiable et partageable sur WhatsApp.
- La récupération automatique est réservée aux comptes associés à une adresse e-mail. Les comptes téléphone seuls n’ont pas de réinitialisation automatique ; la documentation ne promettra plus de lien généré par un administrateur.
- La réponse de récupération reste générique et ne révèle jamais l’existence du compte.
- Les trois parcours de création de mot de passe (inscription, acceptation d’invitation, réinitialisation) demandent une confirmation et proposent afficher/masquer.
- À l’inscription, l’exemple du champ téléphone devient un placeholder international dérivé du pays sélectionné. Aucun préfixe distinct n’est ajouté à la valeur saisie.
- Il n’y a pas de vérification d’adresse e-mail lors de l’inscription initiale.
- Envoi différé par boîte d’envoi PostgreSQL, et non appel Resend dans le chemin HTTP de récupération.

## Architecture

### Envoi et configuration

- Isoler Resend derrière un fournisseur d’e-mail injectable, appelé depuis un worker d’envoi de l’API.
- Ajouter une table de boîte d’envoi avec type de message, état, nombre de tentatives, prochaine tentative, verrou temporaire, horodatage d’envoi, erreur assainie et payload chiffré.
- Créer l’invitation et sa demande d’e-mail dans la même transaction. Sans adresse, créer l’invitation seule.
- Pour la récupération, chaque demande HTTP met en file une tâche générique de recherche d’adresse. Le worker recherche ensuite le compte et ne crée un jeton que si cette adresse correspond à un compte ; l’absence de compte n’envoie aucun e-mail. Ainsi la réponse HTTP ne dépend pas de l’envoi Resend ni de la présence du compte.
- Traiter les tâches avec verrouillage compatible avec plusieurs instances, reprises à délai progressif et nombre maximal de tentatives. À l’échec définitif, conserver l’état d’échec et produire un journal structuré sans jeton ni adresse complète. Le statut d’envoi d’une invitation est consultable depuis l’écran des invitations.
- Chiffrer les payloads qui contiennent des jetons à usage unique avec AES-256-GCM et une clé dédiée configurée par variable d’environnement. Effacer le payload après livraison ; ne jamais écrire le jeton dans les logs.
- Valider au démarrage `RESEND_API_KEY`, `EMAIL_FROM` (adresse d’expédition vérifiée chez Resend) et `EMAIL_OUTBOX_ENCRYPTION_KEY` (clé de 32 octets encodée en base64), conformément à C-A-13. Ajouter uniquement des noms et instructions de génération à `.env.example`, jamais les secrets réels.
- Construire les URL à partir de `PUBLIC_APP_URL`. Les contenus d’e-mail sont en français.

### Parcours de récupération

1. La page demande l’adresse e-mail du compte et affiche ensuite le même message générique que l’adresse existe ou non.
2. Le worker crée un jeton aléatoire, ne stocke que son empreinte dans `password_resets`, puis place le lien dans le payload chiffré de la boîte d’envoi.
3. Le lien ouvre `/reinitialiser-mot-de-passe` avec un jeton à usage unique et une nouvelle page de saisie du mot de passe et de confirmation.
4. `POST /auth/reset-password` valide atomiquement un jeton non expiré et non consommé, hache le nouveau mot de passe avec Argon2id, consomme les autres jetons actifs du compte et révoque ses jetons de rafraîchissement.
5. Un jeton expiré, inconnu ou déjà utilisé est refusé avec un message utilisateur non sensible. La durée du lien reste celle de la documentation de sécurité : 30 minutes.
6. La demande et la validation restent limitées en débit. Le `POST` respecte l’exigence d’idempotence existante.

### Invitations

- Ajouter un champ facultatif e-mail au formulaire et au contrat d’invitation.
- L’API crée l’invitation à usage unique et met l’e-mail en file dans la même transaction.
- Le lien manuel reste disponible et son comportement d’expiration de 72 heures n’est pas modifié.
- Les états « non demandé », « en attente », « envoyé » et « échec » sont compréhensibles depuis l’écran des invitations ; en cas d’échec, le lien manuel reste utilisable.
- L’acceptation conserve les identifiants téléphone ou e-mail existants ; le lien d’invitation reste le mécanisme de preuve d’accès.

### Formulaires

- Inscription : conserver le choix du pays et le champ téléphone/e-mail ; formater `phoneExample` en international avec le pays sélectionné pour le placeholder.
- Ajouter confirmation et bouton accessible afficher/masquer au mot de passe d’inscription et d’acceptation d’invitation.
- Créer la page `/reinitialiser-mot-de-passe` avec les mêmes contrôles et erreurs de validation localisées en français.
- La récupération ne présente plus le téléphone comme canal d’envoi.

## Changements attendus

- API : configuration, service Resend, worker/outbox, schéma et migration Prisma, parcours de réinitialisation, ajout d’adresse et état d’envoi des invitations.
- Contrats : schémas stricts et types pour les nouvelles entrées/réponses.
- Web : pages d’inscription, invitation, mot de passe oublié, nouvelle page de réinitialisation et écran des membres.
- Documentation : `.env.example`, README développeur, UC-02, fonctionnalités, architecture de sécurité et stratégie de tests.

## Vérification

- Tests d’intégration PostgreSQL : récupération avec adresse connue/inconnue (réponse identique), jeton valide/expiré/réutilisé, révocation des sessions, invitation avec/sans e-mail et création atomique de l’outbox.
- Tests du worker : chiffrement/déchiffrement, verrouillage concurrent, succès, reprise après erreur et échec final sans fuite de données personnelles ou de jeton dans les logs.
- Tests web : confirmation de mot de passe, visibilité, erreur en cas de non-correspondance, placeholder international réactif au changement de pays, invitation manuelle conservée.
- Parcours Playwright mobile (390 × 844) pour l’invitation et la récupération ; fournisseur Resend simulé, aucun appel réseau réel.
- Vérifications finales : lint, typecheck, tests ciblés, build et parcours e2e touchés.

## Hors périmètre

- SMS, WhatsApp automatisé et récupération des comptes téléphone seuls.
- Vérification d’e-mail à l’inscription.
- Interface d’administration générale de la boîte d’envoi ou renvoi manuel automatisé.
- Gestion de campagne ou d’autres e-mails métier.
