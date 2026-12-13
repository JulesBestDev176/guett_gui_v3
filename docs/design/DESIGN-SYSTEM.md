> **V3 :** design system repris de V2 (marque Guett Gui, jetons, règles d’expérience). Les classes sont Tailwind v4 et s’appliquent telles quelles aux composants Angular de `apps/web/src/app/shared/ui`. Navigation mobile V3 : voir [ECRANS.md](ECRANS.md) (barre basse à 5 entrées + bouton « + »), qui remplace la section « Navigation » ci-dessous.

# Design system FarmPilot

Repris **à l'identique** de ParcoursFit (Gympass_V2, `apps/frontends/gym-app`, maquettes `design/Gympass v5.dc.html`). Les tokens sont dans [design/tokens.css](tokens.css). Seul le contenu métier change.

## Fondations

| Élément      | Valeur                                                                                                |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| Police       | **Geist** 300/400/500/600 (Google Fonts), `font-feature-settings: 'ss01'`                             |
| Marque       | `forest #0E3B2C` (surfaces sombres), `lime #BDEB3F` (action principale), `brand #1FA34A` (focus)      |
| Neutres      | `ink #13201A`, `muted #56625A`, `subtle #7A857E`, `canvas #F8F9F6`, `line #E1E5DF`                    |
| États        | succès `#14603F`, attention `#8A4B06`, danger `#A12C2C`, info `#1F4F7A` (texte foncé sur fond teinté) |
| Prévisionnel | `forecast #6B5BD2` + motif hachuré : jamais confondu avec le réel (M24)                               |
| Rayons       | cartes 20–22 px, champs/boutons 11–12 px, puces 5 px, avatars ronds                                   |
| Ombres       | sidebar : `0 18px 40px -18px color-mix(forest 55%)` ; cartes : bordure `line` plutôt qu'ombre         |
| Mouvement    | `.page-enter` 200 ms, `.rise` 320 ms, `.panel-in` 220 ms ; désactivés si `prefers-reduced-motion`     |

## Mise en page (identique au gym-app)

- **Bureau (≥ 768 px)** : sidebar `bg-forest` flottante, collante (`top-3.5`, `rounded-[24px]`, hauteur `100vh-29px`), repliable ; logo, navigation verticale (icônes Lucide 17,5 px), pied avec repli, déconnexion, avatar à anneau `lime/50`.
- **Téléphone (< 768 px)** : barre supérieure collante `h-14 rounded-[18px] bg-forest`, menu en tiroir `w-[min(300px,85vw)]` avec voile `rgba(16,40,30,.45)`.
- Contenu sur `canvas`, cartes blanches `rounded-[20px]` bordure `line`.
- Bandeau de synthèse `bg-forest text-white rounded-[20px]` en tête de tableau de bord (grille `auto-fit minmax(150px,1fr)`).

## Composants (à porter dans `libs/shared/ui`)

| Composant            | Règle                                                                                                           |
| -------------------- | --------------------------------------------------------------------------------------------------------------- |
| Bouton primaire      | `h-[50px] rounded-xl bg-lime text-forest font-semibold` sur fond sombre ; `bg-forest text-white` sur fond clair |
| Bouton icône         | `size-11` (44 px) minimum — cible tactile                                                                       |
| Champ                | libellé au-dessus, unité affichée à droite (« œufs », « kg », « FCFA »), 16 px sur mobile                       |
| StatCard             | libellé + icône 26 px, valeur, sous-titre ; **dénominateur et période affichés**                                |
| Sheet / panneau      | panneau latéral `.panel-in` sur bureau, plein écran sur téléphone                                               |
| Toast                | confirmation brève, `aria-live="polite"`                                                                        |
| Badge d'état         | puce `rounded-[5px]` texte 10 px majuscules (ex. `REMPLISSAGE`, `EN ATTENTE`)                                   |
| SyncBadge            | synchronisé / en attente / échec / conflit, toujours visible sur une saisie hors ligne                          |
| Jauge de remplissage | barre `h-[8px] rounded-[4px]` segmentée par ajout (couleur par lot), `n / capacité`                             |
| Message d'écran      | carte centrée `max-w-[440px] rounded-[22px] bg-white p-8` sur `bg-forest` (accès refusé, indisponible)          |

## Règles d'expérience (CDC §27)

1. **Mobile d'abord** : chaque parcours quotidien (ponte, ajout, mirage, retrait, pesée, soin) faisable au pouce en moins de 30 s.
2. **Lisible en extérieur** : contraste AA minimum, texte de valeur ≥ 15 px, pas d'information portée par la seule couleur.
3. **Formulaires courts** : champs essentiels visibles, compléments derrière « Plus de détails ».
4. **Listes de choix** pour motifs et catégories, toujours avec « Autre » + note libre.
5. **Unités partout** ; montants dans la devise de l'élevage (au Sénégal : FCFA sans décimales, `12 500 FCFA`).
6. **Confirmation** des actions sensibles (dépassement de capacité, clôture de session, correction) avec motif.
7. **Alertes hiérarchisées** : seules les alertes importantes en tête ; le reste dans le centre d'alertes.
8. **Graphiques** avec période, dénominateur et source ; le prévisionnel en `forecast` hachuré.
9. **États** prévus pour chaque écran : chargement, vide (avec action), erreur, accès refusé, hors ligne.
10. **Accessibilité** : anneau de focus unique `brand`, cibles 44 px, `aria-label` sur icônes seules, `lang="fr"`.

## Navigation (proposition)

Tableau de bord · Ponte & œufs · Couveuses · Cheptel · Lots d'élevage · Santé · Stocks · Ventes · Dépenses · Rapports · Alertes · Paramètres.

Les entrées non encore livrées sont masquées (pas de « bientôt » factice).

## Marque

L'application porte la marque de l'exploitation : **Guett Gui — « L’élevage, notre passion »**. Le nom technique du projet reste FarmPilot (code, dépôts).

- **Menu étendu** (barre latérale, menu mobile) : logo complet sur une carte blanche (« Gui » est noir).
- **Menu réduit**, barre mobile, favicon de l'onglet, icônes PWA : le coq seul, sur tuile blanche.
- **Rapports et impression** : logo complet en en-tête.
- Un logo propre à l'exploitation, choisi dans les paramètres, remplace les deux ; « Revenir au logo par défaut » rétablit Guett Gui.

### Couleurs tirées du logo

Le logo est vert `#04b14a` et noir. Les jetons (`design/tokens.css` = `src/styles.css`) en dérivent :

| Jeton               | Valeur                | Usage                                                                     |
| ------------------- | --------------------- | ------------------------------------------------------------------------- |
| `forest`            | `#02803a`             | vert du logo, sidebar, bande de synthèse, action principale (blanc 5,1:1) |
| `forest-hover`      | `#026f32`             | survol de l'action principale                                             |
| `lime`              | `#ffffff`             | accent sur fond vert (élément actif : fond blanc, texte vert)             |
| `brand`             | `#04a043`             | focus, barres de taux, 1re série des graphiques (≥ 3:1 sur blanc)         |
| `logo`              | `#04b14a`             | vert exact du logo : aplats décoratifs, étoiles                           |
| `chart-2`           | `#6250d6`             | 2e série des graphiques (dépenses), validée avec `brand` (CVD ΔE 28,8)    |
| `forest-muted`      | `#e6f7ec`             | texte secondaire sur fond vert (4,5:1)                                    |
| `forest-tint`       | `#eaf6ee`             | fond léger d'élément actif                                                |
| `ink`               | `#111512`             | texte principal, proche du noir du logo                                   |
| `success` / `-tint` | `#0b6a33` / `#e5f5ea` | état « bon », même teinte que le logo                                     |

Le vert exact du logo ne porte jamais de texte blanc (2,8:1, insuffisant) : le texte blanc se pose sur `forest`, le même vert un peu plus soutenu. Aucune couleur de marque n'est écrite en dur dans un composant.
