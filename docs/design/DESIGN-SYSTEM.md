# Design system Ngunu gui (mobile)

Design « ferme illustrée » de décembre 2026. Les jetons sont définis dans `apps/web/src/styles.css` (qui fait foi) et recopiés dans [tokens.css](tokens.css). Les classes sont Tailwind v4, les composants Angular sont dans `apps/web/src/app/shared/ui`, les décors dans `apps/web/src/app/shared/scene`. Navigation et écrans : [ECRANS.md](ECRANS.md).

## Idée directrice

Un éleveur marche dans sa ferme : il avance d'une étape à l'autre à la bienvenue, à l'accueil et en haut de chaque onglet. L'œuf est la forme de la marque : bouton de l'assistant, étapes, grands compteurs, jours du calendrier. Le vert structure et fait agir ; le corail alerte.

| Rôle | Jeton | Valeur | Usage |
| --- | --- | --- | --- |
| Agir et structurer | `action`, `deep` | `#0b5c3a` | bouton principal, bandeau `.hero`, choix sélectionné, onglet actif |
| Presse | `now`, texte `now-ink` | `#ff8a68`, `#3a0e03` | en retard, étape à faire maintenant ; jamais du texte blanc dessus |
| Bientôt, grave | `soon`, `bad` | `#7a2410`, `#a5371b` | texte sur `#ffdccf`, toujours avec une icône ou un mot |
| Bon | `good` | `#0b7a4b` | encaissé, à jour |
| Doux | `mint`, `brand-tint`, `tile` | `#cdefd8`, `#e6f5ec`, `#e1efe7` | texte secondaire sur vert, tuiles d'icône, faits |
| Prévu | `forecast` | `#0b5c3a` | `≈`, étiquette « Prévu » et bord en tirets |
| Fond et texte | `canvas`, `ink`, `text` | `#eef9f2`, `#14172b`, `#565c66` | dégradé vert très pâle vers blanc, cartes blanches à fine bordure |

## Typographie et formes

- **Plus Jakarta Sans** partout, embarquée, sans appel réseau. Chiffres en `tnum`.
- Texte courant 15 à 17 px, champs 16 px minimum, chiffre du bandeau 34 px et plus.
- Rayons : carte 22 px, bandeau 28 px, feuille 32 px, boutons et puces en capsule.
- Mouvement : l'éleveur, le défilement de l'accueil et le globe s'arrêtent avec `prefers-reduced-motion` ; l'accueil a aussi un bouton pause.

## Composants

| Composant | Règle |
| --- | --- |
| `gg-scene` | décor animé d'un onglet ; `[step]` déplace l'éleveur, le balayage change d'étape |
| `gg-path-steps` | quatre étapes en forme d'œuf sous le décor, chacune avec son chiffre |
| `.hero` + `gg-art` | en tête de fiche : l'état en une phrase, un grand chiffre, un dessin ; `.hero-tag-late` si c'est en retard |
| `.actions`, `.action` | 2 à 4 actions de la fiche, sous le bandeau |
| `.facts` | faits courts (libellé, valeur) |
| `.row` dans `.card-flush` | liste ; tuile, titre, sous-titre, valeur ou `.badge` |
| `gg-text-field`, `gg-select-field` | champ avec icône et libellé flottant, erreur sous le champ |
| `gg-money-field` | grand montant dans la devise de l'élevage, lu avec `Format.parseMoney` |
| `gg-date-field` | calendrier en feuille : raccourcis, mois, saisie `JJ/MM/AAAA`, bornes `min` et `max` ; aucun `type="date"` natif |
| `gg-stepper` | `lg` : le chiffre dans un œuf ; sinon en ligne |
| `gg-chips`, `gg-segmented` | choix courts visibles, `role="radio"` et `aria-checked` |
| `gg-sheet` | saisie courte en feuille du bas |
| `.bottom-bar` | l'action principale de la page, une seule |
| `gg-rate` | taux avec dénominateur, ou « Pas assez de données » ; jamais 0 % par défaut |
| `gg-globe` | globe de points de l'assistant : au repos, écoute, réfléchit, parle |

## Règles d'expérience

1. **Mobile d'abord** : chaque saisie quotidienne se fait au pouce, en moins de 30 s.
2. **La tâche avant le chiffre** : l'accueil montre d'abord quoi faire, puis l'état de l'élevage.
3. **Une date sur chaque saisie** : aujourd'hui par défaut, modifiable, jamais dans le futur sauf une livraison, un vaccin ou un prix à venir.
4. **Lisible dehors** : contraste AA au minimum, aucune information portée par la seule couleur.
5. **Unités partout** ; montants dans la devise de l'élevage, dates et décimales dans sa langue.
6. **Confirmation** des actions sensibles, avec motif. L'assistant relit ce qu'il va enregistrer avant de le faire.
7. **États** prévus sur chaque écran : chargement, vide avec action, erreur, accès refusé, hors ligne.
8. **Accessibilité** : focus visible, cibles de 44 px, `aria-label` sur les icônes seules, `lang="fr"`.
9. **Mots simples et peu de texte** : les boutons disent ce qu'ils font (« Livrer 10 sujets », « Encaisser 40 000 FCFA »).

## Marque

L'application porte la marque de l'exploitation : **Ngunu gui, « L’élevage, notre passion »**. Le coq seul sert de favicon et d'icône PWA ; le logo complet va en tête des rapports et impressions. Le vert exact du logo ne porte jamais de texte blanc (contraste insuffisant) : le texte blanc se pose sur `action` ou `deep`.
