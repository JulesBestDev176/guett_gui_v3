# Reprise des éclosions de 2026

Le fichier `reprise-poussins-2026.csv` reprend les observations dans l’ordre des dates. L’élevage choisi est Guett Gui et la race est Goliath. L0 et L1 restent des références du relevé, faute de numéros de chargement confirmés. Aucun effectif ni aucune vente n’a été enregistré en production.

| Période ou source | Éclosions notées en positif | Points à rapprocher |
| --- | ---: | --- |
| Septembre et octobre | 39 | Trois lignes négatives pour un total de −4. Les deux lignes du 22 septembre donnent trois poussins au total. |
| L0 | 25 | Le 3 décembre, 5 sont éclos et 1 est décédé, soit 4 survivants ce jour-là. |
| L1 | 6 | Trois dates d’éclosion. |
| Total brut du relevé | 70 | Somme des nombres positifs recopiés, avant interprétation ou rapprochement. |

## Animaux conservés

- **Septembre** — 4 femelles conservées, dont 3 noires et 1 rouge. Les dates exactes sont inconnues. Aucun jour d’éclosion n’est attribué à ce groupe.
- **Croissance, L0 du 25 novembre** — 5 sujets conservés sur les 6 éclos notés ce jour-là, dont 4 femelles et 1 mâle. Le sort du sixième sujet reste à rapprocher du relevé de ventes ou des autres mouvements.

## Reprise en base préparée

Le script `reprise-poussins-2026-croissance.sql` crée deux lots pour les 4 femelles et le mâle du 25 novembre. Il ne crée ni chargement d’incubation, ni vente, ni sixième sujet. Il s’arrête si un lot Goliath existe déjà à cette date pour éviter un double comptage. Le statut est actif. Le modèle ne dispose pas d’un statut « croissance uniquement » qui exclut un lot des disponibilités commerciales.

Les autres lignes restent dans le relevé d’import, avec leurs dates. Les nombres négatifs sont conservés comme annotations du relevé et ne déclenchent aucun décès ni retrait. Les quatre femelles de septembre sont séparées du stock importable en attendant une date d’éclosion ou une façon validée de représenter un âge approximatif.

## Conditions de reprise

- Rattacher les lignes à l’élevage, à la race et aux chargements existants quand ils sont connus. Les couleurs sont des descriptions des sujets. Les codes L0 et L1 restent les références du relevé.
- Conserver les dates d’éclosion. Rattacher les décès et les sujets conservés à leur origine sans les compter une seconde fois comme des éclosions.
- Ajouter les ventes séparément à réception de leur relevé. Le total brut des éclosions ne représente pas le stock actuel ni le stock disponible à la vente.
- Contrôler les lots et événements déjà présents avant l’import pour éviter les doublons.
