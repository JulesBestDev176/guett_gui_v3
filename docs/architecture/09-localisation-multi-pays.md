# Localisation : Sénégal par défaut, autres pays par paramétrage

Décision : [ADR 0012](../adr/0012-localisation-parametrable.md). Principe : **rien de propre au Sénégal n'est codé en dur**. Le Sénégal est le **profil pays par défaut** ; un autre pays = un autre profil + des paramètres d'élevage, sans changer le code.

## 1. Ce qui dépend du pays

| Élément                   | Sénégal (défaut)                                  | Où c'est paramétré                                   |
| ------------------------- | ------------------------------------------------- | ---------------------------------------------------- |
| Devise                    | `XOF` (FCFA), 0 décimale                          | `farms.currency_code` (ISO 4217) + table `currencies` |
| Affichage des montants    | `12 500 FCFA` (espace fine insécable, symbole après) | `Intl.NumberFormat(locale, {style:'currency', currency})` + surcharge du symbole (`FCFA`) dans `currencies.display_symbol` |
| Langue de l'interface     | français (`fr`)                                   | choix gardé sur l'appareil (`gg.language`), sinon langue du téléphone ; `ar` possible (R-T-13) |
| Format régional           | `fr-SN` (dates JJ/MM/AAAA, semaine du lundi)      | `farms.locale` (BCP 47)                              |
| Fuseau horaire            | `Africa/Dakar` (UTC+0, sans heure d'été)          | `farms.timezone` (IANA)                              |
| Indicatif téléphonique    | `+221`, numéros à 9 chiffres                      | `farms.country_code` (ISO 3166-1) → `libphonenumber-js` |
| Moyens de paiement        | Espèces, Wave, Orange Money, Free Money, virement | référentiel `payment_methods` par élevage, pré-rempli selon le pays |
| Unités                    | kg, g, litre ; plateau de 30 œufs                 | `farms.unit_system` (`METRIC` / `IMPERIAL`) + `tray_size` |
| Taxes                     | aucune TVA appliquée par défaut                   | `farms.tax_mode` (`NONE` / `INCLUDED` / `ADDED`) + `tax_rate` — V2, prévu dans le modèle |
| Mentions sur les reçus    | nom de l'élevage, téléphone, NINEA facultatif     | `farms.legal_info` jsonb (libellés libres)           |
| Calendrier vaccinal, symptômes, canaux clients | valeurs génériques             | référentiels de l'élevage                            |
| Protection des données    | loi sénégalaise n° 2008-12 (CDP)                  | textes légaux par pays dans `legal/<pays>/` (CGU, confidentialité) |

## 2. Profils pays

Table de référence (seed, versionnée) `country_profiles` : `country_code`, `default_currency`, `default_locale`, `default_timezone`, `default_language`, `payment_methods[]`, `unit_system`, `tray_size`, `phone_example`.

| Pays (exemples) | Devise | Locale | Fuseau | Paiements pré-remplis |
| --------------- | ------ | ------ | ------ | --------------------- |
| Sénégal `SN`    | XOF    | fr-SN  | Africa/Dakar | Espèces, Wave, Orange Money, Free Money, virement |
| Côte d'Ivoire `CI` | XOF | fr-CI  | Africa/Abidjan | Espèces, Wave, Orange Money, MTN MoMo, Moov Money |
| Mali `ML`       | XOF    | fr-ML  | Africa/Bamako | Espèces, Orange Money, Moov Money, Wave |
| Cameroun `CM`   | XAF    | fr-CM  | Africa/Douala | Espèces, MTN MoMo, Orange Money |
| France `FR`     | EUR (2 décimales) | fr-FR | Europe/Paris (heure d'été) | Espèces, carte, virement |

À la création de l'élevage, le choix du **pays** pré-remplit tout ; chaque valeur reste modifiable. Ajouter un pays = ajouter une ligne de profil (et des textes légaux), pas de code.

## 3. Règles techniques

1. **Argent** : entier en **plus petite unité** de la devise de l'élevage (`amount_minor`). XOF : 1 = 1 FCFA ; EUR : 1 = 1 centime. Les calculs se font en entiers ; les arrondis (prix × quantité, remises, %) utilisent une fonction unique `roundMoney()` de `libs/domain` (arrondi bancaire au plus petit multiple autorisé ; XOF sans décimales). **Jamais de `number` flottant pour additionner de l'argent.**
2. **Une devise par élevage** (pas de multi-devise en V1). La devise ne peut plus changer dès qu'une donnée financière existe (sinon migration assistée).
3. **Dates métier** = `date` calculée dans le fuseau de l'élevage par `libs/domain/time` (`@date-fns/tz`) ; jamais `new Date()` brut dans le métier : on injecte une `Clock` (`clock.today(farm)`), ce qui rend les tests déterministes. Les fuseaux avec **heure d'été** sont couverts par les tests (France).
4. **Âges et jours d'incubation** en jours calendaires locaux (J0 = jour local du chargement).
5. **Téléphones** stockés en **E.164** (`+221771234567`), saisis au format local, validés avec `libphonenumber-js` selon le pays de l'élevage ; affichage national.
6. **Textes de l'interface** : toutes les chaînes passent par des clés de traduction (**Transloco**, chargement à l'exécution, fichiers `apps/web/src/app/core/i18n/{fr,ar}.json`, appel `tr('cle', { count })`) — aucune chaîne en dur dans les templates. Français et arabe ; l'arabe se charge seulement s'il est choisi. Pluriels par clés suffixées (`_one`, `_two`, `_few`) selon `Intl.PluralRules` ; en arabe, `agree` accorde en plus les noms comptés courants. Une garde de CI refuse une clé sans traduction.
7. **Libellés des référentiels** (motifs, catégories) : stockés par élevage dans la langue de l'élevage ; les valeurs de départ sont semées depuis des fichiers par langue.
8. **Textes écrits par le serveur** (erreurs, journal, alertes, tâches, valeurs de départ) : en français dans l'API et la base, traduits à l'affichage par `serverText` (`server.ar.json`, avec `{valeur}` pour les parties variables). Une valeur envoyée au serveur n'est jamais traduite. La même garde vérifie que chaque texte de l'API y figure. Les e-mails et exports restent en français. Les PDF/CSV/e-mails générés côté serveur utilisent la langue et la locale de l'élevage (fichiers `apps/api/src/i18n/<lang>.json`).
9. **Formats d'export** : CSV en UTF-8 avec BOM, séparateur `;` pour les locales françaises, nombres sans séparateur de milliers ; colonnes montants en unité principale avec le code devise dans l'en-tête.
10. **Tranches d'âge, durées, ratios** : déjà paramétrables (P10) ; aucun lien avec le pays.

## 4. Tests de localisation

- `libs/domain` : `roundMoney` (XOF 0 décimale, EUR 2), `formatMoney` (`fr-SN` → `12 500 FCFA`, `fr-FR` → `12 500,00 €`), fuseaux `Africa/Dakar` et `Europe/Paris` autour du changement d'heure (âge des œufs, J7 d'un chargement chargé la veille du changement).
- E2E : création d'un élevage `SN` et d'un élevage `FR` ; vérifier devise, téléphone, moyens de paiement pré-remplis.
- Lint : aucune chaîne française en dur dans les templates Angular (règle `@jsverse/transloco-keys-manager` ou script de détection) ; aucune chaîne `'XOF'`, `'FCFA'`, `'Africa/Dakar'`, `'+221'` dans le code hors seeds et tests.
