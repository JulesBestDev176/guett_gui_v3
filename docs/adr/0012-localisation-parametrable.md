# ADR 0012 — Localisation paramétrable : Sénégal par défaut, autres pays sans code

**Statut :** accepté (12/12/2026).

## Contexte
L'application démarre au Sénégal (FCFA, `Africa/Dakar`, +221, Wave/Orange Money, français). Le porteur veut pouvoir l'ouvrir plus tard à d'autres pays. Les premiers documents codaient « FCFA » et « Dakar » en dur.

## Décision
1. Profils pays (`country_profiles`) semés et versionnés ; l'élevage choisit son pays et hérite devise, locale, fuseau, langue, moyens de paiement, système d'unités, taille de plateau — tout reste modifiable.
2. Argent en entier dans la **plus petite unité** de la devise de l'élevage, une devise par élevage, arrondis centralisés (`roundMoney`).
3. Temps métier via une `Clock` injectée et le fuseau de l'élevage ; téléphones en E.164 (`libphonenumber-js`).
4. Interface entièrement traduite par clés (**Transloco**, runtime), français seul au lancement ; l'API ne renvoie que des codes d'erreur.
5. Taxes prévues dans le modèle (`tax_mode`, `tax_rate`) mais non activées en V1.

## Conséquences
- Ouvrir un pays XOF voisin = ajouter un profil ; un pays à devise décimale ou à heure d'été est déjà couvert par les tests.
- Léger surcoût initial (clés de traduction, `Clock`), évitant une réécriture plus tard.
- Détails : [architecture/09](../architecture/09-localisation-multi-pays.md).
