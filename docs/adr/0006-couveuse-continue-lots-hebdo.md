# ADR 0006 — Couveuse en remplissage continu, lots d'œufs de durée paramétrable

**Statut :** accepté (12/12/2026), amendé le même jour avant tout code (durée de lot paramétrable, race par lot). Remplace en partie V2-0004 (sessions d'incubation, lot d'œufs par ponte).

## Contexte
Fonctionnement réel : collecte quotidienne (~5 œufs) ; **7 jours de ponte = un lot** aujourd'hui, peut-être 2 jours demain avec plus de reproducteurs ; un œuf de plus de 7 jours n'est plus couvable ; la couveuse est remplie **en continu** (toute place libérée, au mirage J7 ou à la clôture J24, est comblée). Il n'y a donc pas de « session » qui démarre et finit pour toute la couveuse.

## Décision
1. **Collecte** (`EggCollection`) = ponte d'un jour pour un groupe : elle porte la date, donc l'**âge** et la **péremption**. Le stock d'œufs est tenu **par collecte**.
2. **Lot d'œufs** (`EggLot`) = regroupement des collectes d'**une race** (et d'un groupe) sur une période de **N jours**, N étant un paramètre de l'élevage (7 par défaut). Changer N ne modifie pas les lots passés.
3. Pas de session obligatoire : une couveuse (automatique ou manuelle, avec son propre nombre de places) reçoit des **chargements** (`IncubationBatch`) d'une seule race, chacun avec ses origines (`BatchSource` : collecte, lot, quantité, âge) et **son propre calendrier** copié des paramètres de race (J7, J21, J22, J24).
4. Occupation de la couveuse = somme des présents des chargements non clos ; capacité contrôlée à chaque chargement par écriture conditionnelle.
5. Mirages, retraits, éclosions et clôture se rattachent au chargement ; la sortie des poussins (`ChickTransfer`) relie un ou plusieurs chargements à un lot d'élevage.
6. Traçabilité append-only conservée de V2 : remplacement = retrait + nouveau chargement ; corrections par opérations inverses.

## Conséquences
- Le modèle colle au geste de l'éleveur (« je complète les places libres »).
- Bilans par chargement exacts et invariant `chargés = retirés + éclos` après clôture.
- Une notion de « campagne » pourra être ajoutée plus tard comme simple regroupement de chargements, sans migration.
