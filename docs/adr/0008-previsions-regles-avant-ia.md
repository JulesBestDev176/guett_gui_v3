# ADR 0008 — Prévisions par règles avant l'IA ; santé : aide, jamais prescription

**Statut :** accepté (12/12/2026). Reprend et complète V2-0005.

## Contexte
L'éleveur veut savoir combien de poussins il aura à une date, quand augmenter le cheptel ou acheter une couveuse ; l'IA « peut attendre ». Il y a peu d'historique au démarrage.

## Décision
1. Les prévisions V1 sont des **règles déterministes** (docs/fonctionnel/06) dans `libs/domain/forecast`, fondées sur des taux historiques glissants avec **repli sur des hypothèses paramétrables**.
2. Toute prévision expose `kind: 'forecast'`, période, hypothèses, fiabilité (`HISTORY` / `WEAK_HISTORY` / `DEFAULT_ASSUMPTION`) et date de calcul ; affichage distinct du réel.
3. Aucune action automatique (achat, réforme, vente) : recommandations seulement.
4. Santé : aucune dose calculée ; origine du conseil obligatoire ; remèdes traditionnels séparés avec niveau de validation ; signes graves → bandeau vétérinaire.
5. IA/statistiques (anomalies, saisonnalité, assistant symptômes) en S6, seulement quand le volume de données vérifiées le permet, avec les mêmes obligations d'affichage.

## Conséquences
- Résultats explicables et testables dès le premier jour.
- Les modèles futurs remplaceront des hypothèses, pas l'interface ni les contrats.
