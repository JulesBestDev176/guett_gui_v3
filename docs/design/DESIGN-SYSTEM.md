# Design system Guett Gui (mobile)

Refonte de décembre 2026. Les jetons sont définis dans `apps/web/src/styles.css` (qui fait foi) et recopiés dans [tokens.css](tokens.css). Les classes sont Tailwind v4, les composants Angular sont dans `apps/web/src/app/shared/ui`. Navigation et écrans : [ECRANS.md](ECRANS.md).

## Idée directrice

L'œuf est la forme de la marque : bouton « Noter », pastilles d'icônes, progression de la journée. Chaque couleur a un seul rôle.

| Rôle | Jeton | Valeur | Usage |
| --- | --- | --- | --- |
| Structure | `deep` | `#0b3b22` | en-tête des 4 onglets, choix sélectionné |
| Agir | `action` | `#0a7a3a` | bouton principal, onglet actif, liens |
| Maintenant | `now` | `#ffc629` | la prochaine tâche, compteurs ; texte toujours `ink` |
| Œufs | `shell` | `#fbecc4` | aplat des chiffres sur les œufs |
| Couvaison | `hatchery` | `#cfe8d5` | aplat des chiffres sur les couveuses |
| Prévu | `forecast` | `#26675a` | données prévisionnelles, avec `≈`, étiquette « Prévu » et bord en tirets |
| Bon, bientôt, grave | `good`, `soon`, `bad` | `#0a7a3a`, `#664600`, `#b0361b` | texte foncé sur sa teinte `-tint`, toujours avec une icône ou un mot |
| Argent | `income`, `expense` | `#0a7a3a`, `#e0a100` | barres encaissé et dépensé, avec libellé et montant |
| Fond et texte | `canvas`, `ink`, `text`, `detail` | `#f4f6ee`, `#0e1b13`, `#435047`, `#55635a` | fond crème, cartes blanches sans bordure ni ombre |

## Typographie et formes

- **Gabarito** (`font-display`) pour les titres et les grands chiffres, **Figtree** pour le reste. Les deux sont embarquées, sans appel réseau.
- Texte courant 15 à 17 px, champs 16 px minimum, chiffres clés 32 px et plus, en `tnum`.
- Rayons : carte 24 px, bandeau 28 px, feuille 32 px, sélecteurs en capsule.
- Mouvement : 180 à 220 ms, coupé avec `prefers-reduced-motion`.

## Composants

| Composant | Règle |
| --- | --- |
| `gg-page-header` | onglet principal : vert profond, coq en filigrane, contenu `[hero]` ; page intérieure : fond crème et retour |
| `.btn-primary`, `.btn-now`, `.btn-soft`, `.btn-outline` | une seule action principale par écran ; `.btn-now` réservé à ce qui se fait maintenant |
| `gg-segmented`, `gg-chips` | choix courts visibles ; sélection en `deep` et `aria-checked` |
| `gg-stepper` | capsule ; boutons de 72 px sur les saisies du quotidien (ponte, décès) |
| `.tile`, `.row-icon`, `.egg-shape` | icône au trait dans une forme d'œuf |
| `.stat`, `.stat-value`, `.stat-label` | un chiffre, son unité en toutes lettres, un lien vers le détail |
| `.row` dans `.card-flush` | liste ; séparateur en retrait, zone tactile de 56 px au moins |
| `.bottom-bar` | enregistrement collé en bas ; la page réserve sa hauteur |
| `gg-sheet` | feuille du bas pour « Noter » et les saisies courtes |
| `gg-rate` | taux avec dénominateur, ou « Pas assez de données » ; jamais 0 % par défaut |

## Règles d'expérience

1. **Mobile d'abord** : chaque saisie quotidienne se fait au pouce, en moins de 30 s.
2. **La tâche avant le chiffre** : l'accueil montre d'abord quoi faire, puis l'état de l'élevage.
3. **Lisible dehors** : contraste AA au minimum, aucune information portée par la seule couleur.
4. **Unités partout** ; montants dans la devise de l'élevage, dates et décimales dans sa langue.
5. **Confirmation** des actions sensibles, avec motif.
6. **États** prévus sur chaque écran : chargement, vide avec action, erreur, accès refusé, hors ligne.
7. **Accessibilité** : focus visible, cibles de 44 px, `aria-label` sur les icônes seules, `lang="fr"`.
8. **Mots simples** : « Noter », « Ce que je peux vendre », « Qui a fait quoi ». Les boutons disent ce qu'ils font.

## Marque

L'application porte la marque de l'exploitation : **Guett Gui, « L’élevage, notre passion »**. Le coq seul sert de favicon, d'icône PWA et de filigrane ; le logo complet va en tête des rapports et impressions. Le vert exact du logo ne porte jamais de texte blanc (contraste insuffisant) : le texte blanc se pose sur `action` ou `deep`.
