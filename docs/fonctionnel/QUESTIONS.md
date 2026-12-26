# Questions ouvertes

Aucune question ne bloque le démarrage : chaque point a une **valeur par défaut** déjà retenue dans la documentation, et presque tout est un paramètre modifiable dans l'application. Répondre permet d'ajuster les valeurs par défaut avant la génération.

Légende : 🔴 à confirmer avant le lot indiqué · 🟡 utile, peut attendre · ⚪ plus tard

## Œufs et couveuses

| #  | Question | Défaut retenu | Lot |
| -- | -------- | ------------- | --- |
| Q1 🔴 | Un œuf de **exactement 7 jours** est-il encore bon à couver ? (« plus de 7 jours » = 8e jour refusé) | Valide jusqu'à 7 jours inclus, refusé à 8 | S1 |
| Q2 ✅ | Durée d'un lot d'œufs ? | **Paramètre** : 7 jours aujourd'hui, modifiable (ex. 2 jours) ; un lot par race, et par groupe s'il y a plusieurs groupes de la même race | S1 |
| Q2b 🟡 | Avec plusieurs groupes d'une même race, un lot **par groupe** ou un seul lot pour la race ? | Par groupe (meilleure traçabilité des pères) | S1 |
| Q3 🔴 | Combien de **couveuses** aujourd'hui, **automatiques ou manuelles**, et combien de places chacune ? Font-elles aussi **éclosoir** ? | 1 couveuse de 56, fait éclosoir ; type à saisir | S2 |
| Q3b ✅ | « Automatique ou manuelle » = **type de couveuse** (retournement automatique ou à la main) ? | **Confirmé** : type de couveuse ; nombre de places saisi pour chacune | S2 |
| Q3c 🟡 | Couveuse manuelle : combien de **retournements par jour**, et jusqu'à quel jour (souvent J18) ? | 3 fois/jour jusqu'à J18 | S2 |
| Q4 🟡 | Un seul mirage à J7, ou aussi un **second mirage** (J14 ou J18) ? | J7 seulement ; J14 activable | S2 |
| Q5 ✅ | Vente d'œufs ? | **Oui** : œufs fécondés (à couver) et non fécondés (consommation), prix par race | S3 |
| Q5b 🟡 | « Non fécondé » = œufs de poules **sans coq** (groupe sans mâle), ou aussi les œufs **trop vieux** pour couver ? Les **clairs retirés au mirage** (déjà 7 j en couveuse) peuvent-ils être vendus ? | Non fécondés = groupe sans mâle + œufs > 7 j ; clairs du mirage : perte par défaut | S3 |
| Q5c 🟡 | Durée max pour vendre un œuf de **consommation** ? Vente à l'unité ou au **plateau de 30** ? | 21 jours ; unité et plateau | S3 |
| Q5d 🟡 | Faut-il garder les œufs à couver **en priorité pour la couveuse** ou pour les clients ? | Couveuse d'abord (paramètre) | S3 |
| Q6 🟡 | Les poussins qui éclosent à J23 restent-ils aussi 24 h ? Fait-on **une seule sortie** par chargement ou plusieurs ? | Plusieurs sorties possibles, regroupées par jour | S2 |

## Reproducteurs

| #  | Question | Défaut retenu | Lot |
| -- | -------- | ------------- | --- |
| Q7 🔴 | Quelles **races** aujourd'hui (Goliath seulement ?) et combien de **mâles, femelles, groupes** par race ? Les reproducteurs ont-ils une **bague/numéro** ? | Saisie libre de la situation initiale ; numéro attribué par l'app si pas de bague | S1 |
| Q8 🟡 | Pour chaque race : à quel **âge** une femelle commence-t-elle à pondre ? À quel âge la **réformer** ? | À saisir par race | S5 |
| Q9 🟡 | Combien de temps gardez-vous un **mâle** avant de le remplacer ? | 18 mois (alerte, pas règle) | S5 |
| Q10 🟡 | Connaît-on la lignée des reproducteurs achetés (le nom de l'éleveur vendeur suffit-il) ? | Lignée = nom de l'éleveur vendeur | S1 |
| Q11 🟡 | Objectif de femelles reproductrices dans 6 et 12 mois ? | Non fixé : saisi dans le plan | S5 |

## Ventes

| #  | Question | Défaut retenu | Lot |
| -- | -------- | ------------- | --- |
| Q12 🔴 | **Tranches d'âge** exactes et **prix actuels** (1 jour, 1 semaine, 2 semaines ?, 1 mois, 2, 3… adulte) ? | 1 j, 1 sem, 2 sem, 1, 2, 3, 4, 5 mois, adulte ; prix à saisir | S3 |
| Q13 🔴 | Le prix change-t-il selon le **sexe** et selon la **race** ? À quel âge peut-on **sexer** chaque race ? | Prix par race et sexe optionnels ; tri par sexe à partir de ≈ 6–8 semaines | S3 |
| Q14 🟡 | Exigez-vous un **acompte** ? Montant fixe ou % ? Que faire de l'acompte si le client annule ? | Facultatif ; choix à l'annulation (avoir ou remboursement) | S3 |
| Q15 🟡 | **Moyens de paiement** utilisés ? | Espèces, Wave, Orange Money, Free Money, virement | S3 |
| Q16 🟡 | Livrez-vous (frais de livraison) ou le client vient-il chercher ? | Ligne « frais de livraison » facultative | S3 |
| Q17 ⚪ | Voulez-vous envoyer des messages **WhatsApp automatiques** (API payante) ou simplement un bouton qui ouvre WhatsApp avec un texte prérempli ? | Bouton + texte prérempli (gratuit) | S3 |

## Argent et associés

| #  | Question | Défaut retenu | Lot |
| -- | -------- | ------------- | --- |
| Q18 🔴 | Combien d'**associés** ? Qui est administrateur ? | 1 admin + gestionnaires | S0 |
| Q19 🟡 | Faut-il suivre **qui a payé** chaque dépense (un associé avance de l'argent) et les **apports** / la **répartition des bénéfices** entre associés ? | Champ « payé par » (associé ou caisse) ; pas de répartition en V1 | S4 |
| Q20 🟡 | Montants **habituels** des dépenses mensuelles (aliment, électricité, santé) et jour du mois ? | Modèles vides, jour = 1er | S4 |
| Q21 🟡 | Achetez-vous l'aliment en **sacs** (kg par sac) ? Quels aliments (démarrage, croissance, ponte) ? | Unité sac de 50 kg ou kg | S4 |

## Santé

| #  | Question | Défaut retenu | Lot |
| -- | -------- | ------------- | --- |
| Q22 🔴 | Quel **vaccin à J1** (sortie de couveuse) et quel **protocole** ensuite (Newcastle, Gumboro, variole…) selon votre vétérinaire ? | Protocole vide à remplir ; J1 générique | S2 |
| Q23 🟡 | Produits et remèdes traditionnels utilisés aujourd'hui ? | Bibliothèque vide | S4 |

## Technique et organisation

| #  | Question | Défaut retenu | Lot |
| -- | -------- | ------------- | --- |
| Q24 🔴 | **Hébergement** : un VPS avec Dokploy comme pour V2 ? Nom de domaine ? | VPS + Coolify (images GHCR) — décidé ; domaine à définir | S0 |
| Q25 🟡 | Connexion par **e-mail** ou **numéro de téléphone** ? (SMS = coût) | Les deux comme identifiant, mot de passe ; pas de SMS | S0 |
| Q26 🟡 | Un **employé** saisira-t-il des données sans voir les finances ? (rôle Opérateur) | Non en V1 | S5 |
| Q27 🟡 | Avez-vous un **historique** (cahier, Excel) à importer ? | Saisie de la situation initiale seulement | S1 |
| Q28 ⚪ | Nom affiché de l’application ? | **Ngunu gui** depuis le 26/12/2026 (avant : Guett Gui). Les noms techniques gardent `guettgui` | S0 |
| Q29 ⚪ | L’application servira-t-elle à **d’autres éleveurs** (abonnement) ? | Oui : un abonnement par élevage, renouvelé à la main par l’administrateur de la plateforme (ADR 0014) | A |
| Q30 ⚪ | Réseau au poulailler : 3G/4G faible ou **aucun réseau** ? | Faible/intermittent : hors ligne en S5 | S5 |
| Q31 ✅ | Le **site de vente** sera-t-il payant pour les éleveurs ? | Oui, par annonce : 1 000 FCFA par mois au départ, réglable. Paiement vérifié à la main ; le paiement automatique viendra plus tard (ADR 0016) | B |
