# FarmPilot Aviculture

## Cahier des charges fonctionnel et métier

**Version :** 1.0\
**Date :** 15 novembre 2026\
**Statut :** Document de référence pour la conception et la génération
de l'application\
**Nom du projet :** FarmPilot Aviculture (nom provisoire, modifiable)

------------------------------------------------------------------------

# 1. Présentation du projet

## 1.1 Contexte

FarmPilot Aviculture est une application de gestion complète destinée à
une exploitation avicole commune à trois membres. L'exploitation élève
des reproducteurs, collecte et conserve des œufs, utilise une ou
plusieurs couveuses, fait éclore des poussins, élève les jeunes sujets,
puis les vend à des clients ou en conserve certains pour renouveler le
cheptel.

L'application doit centraliser les informations de l'exploitation,
assurer la traçabilité des animaux et des œufs, suivre les opérations
quotidiennes et fournir des indicateurs fiables pour aider à prendre des
décisions.

L'application doit être utilisable depuis un navigateur et proposée sous
forme de PWA, accessible sur les plateformes mobiles compatibles,
notamment Android et iOS. L'expérience doit être pensée en priorité pour
le téléphone, tout en restant confortable sur ordinateur.

## 1.2 Objectifs

-   Centraliser toutes les données de l'exploitation.
-   Suivre le cycle complet : reproducteurs → ponte → stockage des œufs
    → incubation → éclosion → élevage des poussins → vente ou
    renouvellement.
-   Identifier précisément l'origine de chaque œuf et de chaque lot de
    poussins.
-   Gérer plusieurs ajouts d'œufs dans une même session d'incubation, à
    des dates différentes.
-   Enregistrer les œufs retirés et les raisons exactes de leur retrait.
-   Suivre les animaux individuellement lorsque nécessaire et les lots
    collectivement.
-   Prévenir les risques de consanguinité grâce à la généalogie et au
    suivi des lignées.
-   Planifier progressivement l'augmentation du cheptel et de la
    capacité d'incubation.
-   Gérer la santé, les traitements chimiques, les vaccins, les
    vitamines et les pratiques traditionnelles avec un historique
    exploitable.
-   Suivre les stocks, les achats, les dépenses, les ventes, les clients
    et les paiements.
-   Produire des statistiques, des rapports et des alertes.
-   Exploiter les données historiques pour dégager des tendances et,
    lorsque les données le permettent, produire des prévisions.

## 1.3 Principes de conception métier

1.  **Traçabilité :** toute donnée importante doit être rattachée à une
    date, un lot, un animal, une session ou une opération.
2.  **Historique :** une opération validée ne doit pas disparaître
    silencieusement. Les corrections doivent être traçables.
3.  **Pas de mélange des lots :** une couvée peut contenir des œufs de
    plusieurs lots, mais l'origine de chaque ajout doit rester
    identifiable.
4.  **Gestion individuelle et collective :** les opérations doivent
    pouvoir concerner un animal précis, un groupe d'animaux ou un lot
    entier.
5.  **Données partagées :** les trois membres travaillent dans une seule
    exploitation et consultent les mêmes données, selon leurs droits.
6.  **Progressivité :** les fonctionnalités avancées d'analyse et de
    prédiction doivent s'appuyer sur des données réellement collectées.
7.  **Sécurité sanitaire :** une suggestion algorithmique ne doit jamais
    être présentée comme un diagnostic vétérinaire certain ni comme une
    prescription automatique.

------------------------------------------------------------------------

# 2. Périmètre fonctionnel

L'application doit comporter les modules suivants :

1.  Tableau de bord général.
2.  Exploitation et utilisateurs.
3.  Cheptel et fiches individuelles.
4.  Races, lignées et généalogie.
5.  Groupes de reproduction.
6.  Ponte et collecte des œufs.
7.  Stockage et qualité des œufs.
8.  Couveuses et sessions d'incubation.
9.  Éclosion et traçabilité des poussins.
10. Lots d'élevage et croissance.
11. Renouvellement des reproducteurs et planification.
12. Santé, symptômes et épisodes sanitaires.
13. Médicaments, vaccins, vitamines et remèdes traditionnels.
14. Alimentation et stocks.
15. Clients, commandes, réservations et ventes.
16. Achats, fournisseurs, dépenses et trésorerie.
17. Statistiques, rapports et exports.
18. Alertes, météo et informations sanitaires externes.
19. Assistant d'analyse et fonctionnalités prédictives.
20. Paramètres et journal d'activité.

------------------------------------------------------------------------

# 3. Exploitation, membres et droits d'accès

## 3.1 Exploitation commune

L'application représente une seule exploitation partagée par trois
membres. Il ne faut pas créer trois élevages indépendants par défaut.

Toutes les données métier appartiennent à cette exploitation :
reproducteurs, œufs, couvées, poussins, clients, traitements, stocks,
dépenses et ventes.

## 3.2 Comptes utilisateurs

Chaque membre dispose de son propre compte. Les opérations doivent
enregistrer l'auteur et l'heure de création ou de modification.

Rôles recommandés, configurables : - **Administrateur :** gestion des
comptes, paramètres, droits et toutes les données. - **Gestionnaire :**
gestion des animaux, couvées, stocks, santé, ventes et finances. -
**Opérateur :** saisie des opérations quotidiennes selon les
autorisations accordées. - **Consultation :** lecture des informations
et rapports sans modification.

Les rôles sont des propositions fonctionnelles. L'administrateur doit
pouvoir adapter les autorisations.

## 3.3 Journal d'activité

Enregistrer au minimum : - utilisateur ; - action effectuée ; - type et
identifiant de l'objet concerné ; - date et heure ; - ancienne et
nouvelle valeur lorsqu'une donnée est modifiée ; - motif de correction
lorsque cela est pertinent.

------------------------------------------------------------------------

# 4. Cheptel et fiches des animaux

## 4.1 Gestion des animaux

L'application doit permettre de créer une fiche individuelle pour les
reproducteurs et tout animal nécessitant un suivi spécifique.

Champs recommandés : - identifiant unique ; - nom ou numéro
d'identification ; - espèce et race ; - sexe ; - date de naissance ou
âge estimé ; - origine : né dans l'exploitation ou acheté ; - lot
d'éclosion ou fournisseur d'origine ; - père et mère si connus ; -
lignée ; - date d'entrée dans le cheptel ; - statut : en croissance,
reproducteur actif, isolé, malade, vendu, mort, réformé ; - photos
facultatives ; - observations.

Les animaux qui ne sont pas identifiés individuellement peuvent être
gérés dans un lot. L'application ne doit pas obliger à créer une fiche
individuelle pour chaque poussin.

## 4.2 Mouvements du cheptel

Tracer : - naissance ou éclosion ; - achat et entrée ; - transfert entre
groupes ou bâtiments ; - passage en reproduction ; - isolement ; - vente
; - décès ; - réforme ou sortie.

Chaque mouvement modifie les effectifs courants sans effacer
l'historique.

------------------------------------------------------------------------

# 5. Races, lignées et généalogie

## 5.1 Races

Créer un référentiel des races avec : - nom ; - description ; -
caractéristiques connues ; - paramètres de croissance ou de reproduction
facultatifs ; - notes et sources de référence.

Les paramètres doivent être modifiables. Ne pas coder en dur des valeurs
universelles qui pourraient varier selon la souche, l'alimentation et
les conditions d'élevage.

## 5.2 Lignées et origines

Une lignée représente une origine généalogique ou un groupe de parenté
identifié par l'éleveur. Elle ne doit pas être confondue avec la race.

Pour chaque reproducteur acheté : - éleveur ou fournisseur ; -
coordonnées facultatives ; - date et prix d'achat ; - race ; - lignée
déclarée ; - parents connus ou inconnus ; - justificatifs ou notes ; -
statut de vérification de l'origine.

L'application doit distinguer une origine déclarée d'une parenté
effectivement vérifiée.

## 5.3 Généalogie

Enregistrer les liens père-mère-descendant dès que les informations sont
disponibles. Permettre de consulter les ascendants et descendants.

Avant de constituer un groupe de reproduction ou d'associer un mâle à
des femelles, l'application doit : - détecter les ancêtres communs
connus ; - signaler les croisements parent-enfant et frère-sœur ; -
signaler les parentés proches identifiables ; - indiquer lorsque les
informations généalogiques sont insuffisantes ; - conserver la décision
finale de l'éleveur.

Ne jamais déclarer un croisement « sans risque » si la généalogie est
incomplète.

------------------------------------------------------------------------

# 6. Groupes de reproduction

## 6.1 Principe d'élevage actuel

Le fonctionnement communiqué est généralement d'environ un mâle pour
quatre à cinq femelles. Certains groupes peuvent comprendre deux mâles
et plusieurs femelles. Cette proportion doit être un paramètre
indicatif, pas une règle imposée.

## 6.2 Fiche d'un groupe

Champs : - code du groupe ; - nom facultatif ; - date de constitution
; - emplacement ; - race ; - liste des mâles ; - liste des femelles ; -
date de début et de fin d'affectation de chaque reproducteur ; - statut
: actif, en préparation, suspendu, clôturé ; - observations.

## 6.3 Historique des affectations

Un reproducteur peut changer de groupe au cours du temps. Conserver les
périodes d'affectation afin de pouvoir déterminer quels mâles étaient
associés aux femelles au moment de la ponte et de la fécondation
estimée.

## 6.4 Alertes de reproduction

Alerter en cas de : - groupe sans mâle actif ; - proportion
mâles/femelles inhabituelle selon le paramétrage de l'exploitation ; -
reproducteur arrivé à une durée d'utilisation définie ; - baisse
persistante de fertilité ; - risque de parenté connu ; - besoin de
préparer un nouveau mâle.

------------------------------------------------------------------------

# 7. Ponte et collecte des œufs

## 7.1 Enregistrement quotidien

Saisir la ponte par date et par groupe de reproduction, avec : - date de
collecte ; - groupe concerné ; - nombre d'œufs collectés ; - nombre
d'œufs cassés ; - nombre d'œufs sales ou non conformes ; - nombre d'œufs
conservés ; - nombre d'œufs placés directement en couveuse ; -
observations.

Si l'origine d'un œuf ou d'un petit ensemble d'œufs est connue, la
relier au groupe de reproduction et à la période correspondante.

## 7.2 Lots d'œufs

Créer un lot d'œufs avec : - identifiant unique ; - date ou période de
ponte ; - groupe de reproduction d'origine ; - race et lignée si connues
; - quantité initiale ; - quantité disponible ; - lieu et conditions de
stockage ; - statut.

Un lot peut être consommé progressivement : une partie est mise en
couveuse, une autre reste stockée.

## 7.3 Stockage

Les œufs peuvent être placés directement en couveuse si une place est
disponible, ou conservés temporairement en attendant une place.

Enregistrer pour chaque période de stockage : - date de collecte ; -
date d'entrée en stockage ; - emplacement ; - conditions observées si
disponibles ; - date de sortie ; - destination : incubation,
consommation personnelle, autre ; - motif de sortie.

**Règle métier communiquée :** lorsque les œufs conservés dépassent sept
jours, l'éleveur préfère les réserver à sa propre utilisation plutôt que
de les mettre en incubation. Cette règle doit être configurable et
produire une alerte à partir du seuil choisi. L'application doit
calculer l'âge de chaque œuf à la date prévue d'incubation.

## 7.4 Qualité des œufs

Permettre d'enregistrer : - coquille fissurée ; - œuf sale ; - forme
anormale ; - taille inhabituelle ; - autre anomalie.

Ne pas supprimer ces œufs du bilan : ils doivent apparaître dans les
pertes ou les exclusions avec leur motif.

------------------------------------------------------------------------

# 8. Couveuses et sessions d'incubation

## 8.1 Gestion des équipements

Chaque couveuse possède : - identifiant ; - nom ou numéro ; - capacité
maximale ; - type ou modèle facultatif ; - date d'acquisition ; - état :
active, en maintenance, hors service ; - emplacement ; - notes.

**Équipement actuel déclaré :** une couveuse de 56 œufs.

L'application doit permettre d'ajouter d'autres couveuses à mesure que
l'exploitation grandit.

## 8.2 Session d'incubation

Une session correspond à une opération d'incubation dans une couveuse.
Elle peut recevoir plusieurs ajouts à des dates différentes.

Champs : - identifiant de session ; - couveuse ; - date de début ; -
date de fermeture du remplissage ; - capacité ; - statut : préparation,
remplissage, incubation, éclosion, terminée, annulée ; - observations.

## 8.3 Ajouts successifs

Chaque ajout doit être une ligne indépendante : - date et heure d'ajout
; - lot d'œufs d'origine ; - quantité ajoutée ; - âge des œufs au moment
de l'ajout ; - groupe de reproduction d'origine ; - utilisateur ayant
effectué l'ajout ; - observations.

**Règle fondamentale :** ne jamais fusionner les origines des œufs. Une
même session peut contenir plusieurs lots, mais chaque quantité ajoutée
doit garder son lot d'origine.

L'application doit empêcher le dépassement de la capacité de la
couveuse, sauf si un administrateur confirme explicitement une
correction exceptionnelle. Le taux de remplissage doit être visible.

## 8.4 Remplacement des œufs

Lorsqu'un œuf est retiré et remplacé par un autre : - enregistrer le
retrait de l'œuf initial ; - conserver son lot d'origine et son
historique ; - enregistrer séparément le nouvel œuf et son lot ; -
enregistrer les dates et les motifs ; - mettre à jour le nombre d'œufs
présents.

Un remplacement ne doit jamais effacer l'œuf initial ni faire croire que
le nouvel œuf a été incubé depuis la date de l'ancien.

## 8.5 Dates et étapes d'incubation

Pour chaque ajout, calculer les dates théoriques à partir de sa propre
date d'entrée et de paramètres configurables pour la race ou le type
d'œuf : - date prévisionnelle de mirage ; - date de contrôle
intermédiaire ; - date prévisionnelle de transfert en éclosoir, si
applicable ; - date prévisionnelle d'éclosion.

Ne pas attribuer une seule date d'éclosion à tous les œufs d'une session
si les dates d'entrée diffèrent. Afficher les échéances par ajout ou
lot.

## 8.6 Conditions d'incubation

Permettre de consigner, manuellement ou via un équipement connecté si
disponible : - température ; - humidité ; - retournement ; - ventilation
; - coupures électriques ; - incidents ; - interventions et
observations.

Les seuils recommandés doivent être paramétrables et associés à une
source ou à une consigne validée par l'éleveur ou un professionnel.
Prévoir des alertes en cas de valeur hors plage configurée.

------------------------------------------------------------------------

# 9. Mirage, retrait et bilan des œufs

## 9.1 Suivi du mirage

Chaque contrôle peut enregistrer : - date ; - ajout ou lot contrôlé ; -
quantité examinée ; - œufs jugés fécondés ; - œufs clairs/non fécondés
; - embryons vivants observés ; - embryons morts ; - œufs douteux à
revoir ; - opérateur ; - notes.

## 9.2 Motifs de retrait

La liste initiale doit inclure : - œuf non fécondé ; - mort embryonnaire
précoce ; - mort embryonnaire intermédiaire ; - mort embryonnaire
tardive ; - poussin mort dans l'œuf à terme ; - coquille fissurée ou
cassée ; - contamination ou moisissure suspectée ; - fuite ou odeur
anormale ; - autre motif.

Les stades doivent pouvoir être configurés. Un utilisateur peut préciser
le nombre de jours d'incubation au moment du retrait.

## 9.3 Fiche de retrait

Pour chaque retrait : - œuf ou quantité concernée ; - lot d'origine ; -
session et couveuse ; - date d'entrée ; - date du contrôle ou du retrait
; - nombre de jours d'incubation ; - motif ; - constat ou résultat du
mirage ; - photo facultative ; - utilisateur ; - commentaire.

Prévoir une saisie rapide pour un lot d'œufs ayant le même motif, tout
en conservant la quantité et la provenance.

## 9.4 Indicateurs

Calculer clairement, avec leur dénominateur affiché : - œufs placés en
incubation ; - œufs contrôlés ; - œufs fécondés estimés ; - œufs non
fécondés ; - mortalité embryonnaire par stade ; - poussins éclos ; -
poussins vivants à la sortie ; - taux de fertilité ; - taux d'éclosion
des œufs incubés ; - taux d'éclosion des œufs fécondés ; - taux de
pertes embryonnaires.

Les formules doivent être documentées et les résultats ne doivent pas
être calculés si les données nécessaires sont manquantes. Distinguer les
œufs retirés avant incubation des œufs retirés pendant l'incubation.

------------------------------------------------------------------------

# 10. Éclosion et lots de poussins

## 10.1 Enregistrement de l'éclosion

À l'éclosion, enregistrer : - date et période d'éclosion ; - session et
couveuse ; - ajout ou lots d'œufs concernés ; - nombre d'œufs éclos ; -
poussins vivants ; - poussins faibles ou présentant une anomalie ; -
poussins morts à l'éclosion ; - observations.

## 10.2 Traçabilité des origines

Un lot de poussins peut provenir de plusieurs lots d'œufs et de
plusieurs ajouts. Il faut donc conserver une relation entre le lot de
poussins et chaque origine, avec les quantités correspondantes lorsque
connues.

Si plusieurs origines sont mélangées physiquement, le système doit
l'indiquer clairement. Ne pas inventer la filiation individuelle d'un
poussin lorsque seul un lien collectif est connu.

## 10.3 Création d'un lot d'élevage

À la sortie de la couveuse, créer un lot d'élevage avec : - identifiant
; - date d'éclosion ; - nombre initial ; - race ; - origines ; - sexe si
déterminé ; - emplacement ; - objectif : vente, croissance,
renouvellement ou mixte ; - statut.

Un même lot peut faire l'objet de ventes partielles et de conservation
de certains sujets.

------------------------------------------------------------------------

# 11. Élevage, croissance et suivi des lots

## 11.1 Fiche de lot

Suivre : - effectif initial et effectif actuel ; - âge calculé ; -
entrées et sorties ; - mortalité ; - poids moyen ; - alimentation
consommée ; - traitements et vaccinations ; - incidents ; - ventes
partielles ; - animaux conservés pour la reproduction.

## 11.2 Pesées

Enregistrer une pesée par lot ou par animal : - date ; - nombre
d'animaux pesés ; - poids total ; - poids moyen ; - minimum et maximum
facultatifs ; - méthode ou échantillon ; - observations.

Afficher l'évolution du poids et permettre la comparaison entre lots du
même âge et de la même race.

## 11.3 Mouvements et mortalité

Pour toute mortalité : - date ; - lot ou animal ; - quantité ; -
symptômes éventuels ; - cause supposée ou confirmée ; - constat
vétérinaire éventuel ; - observations.

Distinguer une cause suspectée d'une cause confirmée.

------------------------------------------------------------------------

# 12. Renouvellement des reproducteurs et planification

## 12.1 Situation et stratégie actuelles

L'exploitation dispose actuellement : - d'une couveuse de 56 œufs ; -
d'environ huit femelles déjà en production ; - de quatre futures
femelles âgées d'environ trois à quatre mois, susceptibles de rejoindre
le groupe dans un à deux mois selon leur maturité réelle ; - de quatre
autres futures femelles âgées d'environ deux mois, qui nécessiteront
encore plusieurs mois avant d'être candidates à la reproduction.

Ces nombres et âges sont des informations déclarées à la date de
rédaction. Ils doivent être modifiables dans l'application et ne doivent
pas être considérés comme des données permanentes.

L'objectif immédiat est d'augmenter le nombre de femelles afin de
remplir plus rapidement la couveuse de 56 œufs. À terme, l'exploitation
prévoit d'acheter d'autres couveuses et d'augmenter progressivement la
production.

## 12.2 Renouvellement des mâles

La stratégie habituelle est d'acheter les nouveaux mâles auprès d'autres
éleveurs, de préférence de la même race mais de lignées différentes.

L'application doit gérer : - besoin prévisionnel de mâles ; - recherche
et suivi des fournisseurs ; - race et lignée déclarée ; - informations
généalogiques disponibles ; - date d'achat et d'introduction ; - groupe
auquel le mâle est affecté ; - date de remplacement envisagée ; -
historique des mâles utilisés.

Le système doit prévenir lorsqu'un mâle est apparenté à une femelle
selon les données connues, ou lorsque son origine est inconnue. Il doit
aider à préparer le renouvellement, sans décider seul qu'un animal doit
être remplacé.

## 12.3 Renouvellement des femelles

Les femelles peuvent provenir : - de l'élevage, lorsqu'une partie des
poussins est conservée ; - d'achats externes.

Actuellement, les femelles sont souvent conservées parmi les poussins
qui n'ont pas été vendus. L'application doit aider à passer
progressivement à une sélection et à une planification volontaires.

## 12.4 Plan de renouvellement

Créer un plan avec : - objectif de femelles reproductrices ; - effectif
actuel ; - femelles en croissance ; - femelles candidates ; - pertes
estimées configurables ; - nombre à conserver ou à acheter ; - date
estimée d'entrée en reproduction ; - besoins en mâles externes ; -
capacité d'accueil et d'alimentation.

La planification doit tenir compte de la maturité réelle, de la race, de
l'état sanitaire et des observations. Les âges de maturité ne doivent
pas être codés comme des garanties.

## 12.5 Critères de sélection

Permettre de noter les futures femelles selon : - croissance et poids
par rapport à l'âge ; - morphologie ; - état général et historique
sanitaire ; - absence d'anomalies visibles ; - origine et généalogie ; -
performances de ponte lorsqu'elles seront adultes.

La notation est un outil d'aide à la décision. L'éleveur garde la
décision finale.

------------------------------------------------------------------------

# 13. Santé et suivi sanitaire

## 13.1 Objectifs

Le module santé doit fournir un historique fiable de tous les problèmes
observés et de toutes les interventions réalisées, sur un animal
individuel ou sur plusieurs animaux d'un lot.

## 13.2 Épisodes sanitaires

Créer un épisode sanitaire avec : - identifiant ; - date de début ; -
date de fin ou statut en cours ; - animal, groupe ou lot concerné ; -
nombre d'animaux concernés ; - nombre de cas ; - nombre de décès
associés ; - symptômes ; - gravité observée ; - maladie suspectée ; -
diagnostic confirmé, le cas échéant ; - personne ayant observé ou saisi
; - vétérinaire consulté, si applicable ; - photos et pièces jointes
facultatives ; - notes.

## 13.3 Symptômes

Prévoir un référentiel modifiable, avec par exemple : - diarrhée ; -
fientes vertes, blanches, sanguinolentes ou anormales ; - perte
d'appétit ; - amaigrissement ; - baisse d'activité ; - difficulté
respiratoire ; - éternuements ou toux ; - écoulement nasal ou oculaire
; - crête pâle ou changement de couleur ; - boiterie ; - baisse de ponte
; - mortalité inhabituelle ; - autres symptômes libres.

Les symptômes doivent être horodatés et rattachés à l'épisode, au lot ou
à l'animal.

## 13.4 Traitements individuels et collectifs

L'application doit impérativement prendre en charge les deux situations
: - traitement d'un seul animal ; - traitement de plusieurs animaux ou
d'un lot entier.

Pour chaque administration : - produit ou préparation ; - type :
médicament, vaccin, vitamine, complément, remède traditionnel, autre ; -
cible : animal individuel, groupe ou lot ; - quantité d'animaux
concernés ; - date et heure de début ; - durée prévue et durée
réellement appliquée ; - dose et unité telles que prescrites ou décidées
par le professionnel compétent ; - voie d'administration ; - quantité
utilisée ; - personne ayant administré ; - origine du conseil :
vétérinaire, notice, protocole validé, expérience interne, autre ; -
réaction observée ; - résultat et évolution ; - effets indésirables
éventuels ; - notes.

Ne pas proposer de dose médicamenteuse automatique sur la seule base du
poids ou des symptômes. Les prescriptions et posologies doivent provenir
d'une source vétérinaire ou de la notice officielle adaptée.

## 13.5 Historique des médicaments et préparations

Créer une bibliothèque des produits déjà utilisés : - nom commercial ou
nom usuel ; - principe actif si connu ; - catégorie ; - fabricant ou
origine ; - composition ; - forme ; - usage déclaré ; - précautions ; -
contre-indications connues ; - délai d'attente viande/œufs lorsqu'il
existe ; - source de l'information ; - statut : actif, archivé, à
vérifier.

La fiche produit doit afficher tous les épisodes où il a été utilisé,
les lots ou animaux concernés, les résultats observés et les éventuels
effets indésirables.

L'historique doit permettre de retrouver les traitements associés à un
problème passé. Il ne doit pas conclure automatiquement qu'un produit
est efficace ou qu'il faut le réutiliser : les conditions, diagnostics,
doses et résultats doivent être comparés et vérifiés.

## 13.6 Remèdes traditionnels et pratiques non médicamenteuses

Ne pas limiter la bibliothèque aux produits pharmaceutiques. Permettre
d'enregistrer : - nom de la préparation ; - ingrédients ou composition
connue ; - origine de la pratique ; - préparation et mode
d'administration tels que rapportés ; - quantité utilisée et unité ; -
date et durée ; - animaux concernés ; - effets observés ; - effets
indésirables ; - source ou personne ayant conseillé ; - niveau de
validation : anecdote interne, pratique à vérifier, avis professionnel.

Ne pas présenter un remède traditionnel comme efficace ou sans danger
simplement parce qu'il a déjà été utilisé. Ne pas recommander de
remplacer un traitement vétérinaire par une préparation traditionnelle.

## 13.7 Vaccinations

Créer un calendrier vaccinal configurable selon la race, le type
d'élevage et les recommandations vétérinaires locales : - vaccin ; -
maladie ciblée ; - lot ou animaux concernés ; - date prévue ; - date
réellement effectuée ; - rappel ; - quantité utilisée ; - lot et date
d'expiration du vaccin ; - opérateur ; - réaction observée.

Les calendriers sont paramétrables et doivent être validés par un
professionnel compétent.

## 13.8 Isolement et biosécurité

Permettre de signaler : - animal isolé ; - lot placé sous surveillance
; - nettoyage ou désinfection ; - restriction de déplacement ; - visite
vétérinaire ; - incident de biosécurité.

Créer des rappels pour les actions programmées.

## 13.9 Analyses sanitaires

Les tableaux de bord doivent permettre d'analyser : - maladies
suspectées et confirmées par mois ; - symptômes récurrents ; - nombre de
cas par lot ; - mortalité par âge ; - traitements utilisés par épisode
; - résultats observés après traitement ; - récidives ; - évolution par
saison et par année.

L'application doit signaler les tendances statistiques sans prétendre
démontrer une causalité.

------------------------------------------------------------------------

# 14. Météo et alertes sanitaires externes

## 14.1 Prévisions météorologiques

Prévoir une intégration avec un service météo/API approprié à la
localisation de l'exploitation.

Informations souhaitées : - température actuelle ; - températures
minimales et maximales ; - humidité ; - pluie ; - vent ; - prévisions
sur plusieurs jours ; - alertes météo disponibles.

La localisation de l'exploitation doit être configurable. Ne pas
supposer qu'une position approximative du téléphone est l'adresse exacte
de l'élevage.

## 14.2 Conseils de prévention

À partir des prévisions et des paramètres de l'élevage, afficher des
conseils de vigilance : - chaleur : eau disponible, ventilation, ombrage
et surveillance du comportement ; - froid ou variations brusques :
contrôle de la température des poussins et des abris ; - humidité et
pluie : litière sèche, ventilation et contrôle de l'humidité ; -
conditions extrêmes : alerte et liste de vérifications.

Les conseils doivent être contextualisés selon l'âge des animaux et le
type de bâtiment lorsque ces données existent. Éviter les
recommandations dangereuses ou trop précises sans contexte.

## 14.3 Alertes sanitaires externes

Prévoir une architecture permettant de connecter des sources officielles
ou reconnues qui publient des alertes sanitaires avicoles ou animales
: - autorités vétérinaires nationales ; - services officiels de santé
animale ; - organisations internationales ; - bulletins épidémiologiques
reconnus ; - autres fournisseurs fiables.

Pour chaque alerte : - organisme source ; - date de publication ; - zone
géographique ; - maladie ou risque signalé ; - espèces concernées ; -
niveau ou nature de l'alerte ; - lien vers la source ; - date de
dernière vérification.

Ne pas inventer une API ou une alerte. Si aucune API fiable n'est
disponible, prévoir une saisie manuelle ou une consultation de flux
officiels. Distinguer une alerte concernant une région éloignée d'une
alerte concernant la zone de l'exploitation.

------------------------------------------------------------------------

# 15. Assistant intelligent et Machine Learning

## 15.1 Objectif

L'assistant doit aider à comprendre les données de l'exploitation,
détecter des tendances et fournir des pistes d'investigation. Il ne
remplace pas un vétérinaire et ne doit pas établir de diagnostic
définitif.

## 15.2 Aide à l'analyse des symptômes

L'utilisateur décrit les symptômes et choisit l'animal ou le lot
concerné. Le système peut : - retrouver des épisodes historiques
similaires ; - présenter des maladies possibles à examiner ; - expliquer
quels symptômes correspondent aux hypothèses ; - indiquer les
informations manquantes ; - recommander de consulter un vétérinaire
lorsque les signes sont graves ou persistants.

Toujours afficher « hypothèse » ou « piste à vérifier », jamais une
certitude injustifiée. En cas de détresse respiratoire, mortalité
élevée, signes neurologiques, sang dans les fientes ou aggravation
rapide, mettre en avant une consultation vétérinaire rapide et les
mesures de biosécurité adaptées.

## 15.3 Analyse des récurrences

À partir de l'historique : - comparer les épisodes par mois et saison
; - détecter les périodes où certains symptômes apparaissent plus
souvent ; - comparer les lots et tranches d'âge ; - suivre les
mortalités ; - rapprocher les événements des données météo ; - afficher
les limites de l'analyse et la quantité de données disponibles.

Exemple : « Plusieurs épisodes de troubles respiratoires ont été
enregistrés en novembre sur les deux dernières années. » Ne pas annoncer
une prédiction certaine sur la seule base de quelques cas.

## 15.4 Prévisions

Lorsque les données sont suffisantes, envisager : - estimation des
besoins alimentaires ; - estimation du nombre de poussins attendus ; -
prévision de dates d'éclosion ; - estimation des besoins de
renouvellement ; - détection d'une baisse inhabituelle de ponte ou
d'éclosion ; - détection de tendances sanitaires.

Chaque prédiction doit afficher la période, les données utilisées, le
niveau de confiance ou les limites, et la date de mise à jour.

## 15.5 Progression recommandée

-   Première étape : règles métier, filtres et statistiques
    descriptives.
-   Deuxième étape : détection d'anomalies et comparaison historique.
-   Troisième étape : modèles prédictifs après collecte d'un volume
    suffisant de données fiables.
-   Quatrième étape : évaluation régulière des performances et
    correction des biais.

Ne pas entraîner un modèle de diagnostic sur quelques observations non
vérifiées.

------------------------------------------------------------------------

# 16. Alimentation et stocks

## 16.1 Catalogue des aliments

Pour chaque aliment : - nom ; - catégorie : démarrage, croissance,
finition, pondeuse, reproducteur, céréale, complément, autre ; -
fournisseur ; - unité ; - composition ou informations nutritionnelles
facultatives ; - prix d'achat ; - stock actuel ; - seuil d'alerte ; -
date d'expiration si applicable.

## 16.2 Entrées et sorties de stock

Enregistrer : - achat ou entrée ; - consommation ; - transfert ; - perte
ou détérioration ; - ajustement d'inventaire ; - date ; - quantité ; -
prix ; - lot concerné ; - utilisateur.

Le stock doit être calculé à partir des mouvements, avec un historique
consultable.

## 16.3 Consommation par lot

Permettre d'affecter une consommation à un lot d'élevage ou à un groupe
de reproducteurs. Calculer : - quantité consommée ; - coût par lot ; -
consommation moyenne par animal lorsque l'effectif est connu ; -
évolution des dépenses alimentaires.

Les consommations estimées doivent être distinguées des quantités
réellement mesurées.

------------------------------------------------------------------------

# 17. Clients, commandes, réservations et ventes

## 17.1 Fiche client

Champs : - identifiant ; - nom ou raison sociale ; - téléphone ; -
WhatsApp facultatif ; - adresse ou zone ; - type : particulier,
revendeur, éleveur, boutique, autre ; - date de création ; - notes ; -
historique des commandes et paiements.

Éviter de demander des informations personnelles qui ne sont pas
nécessaires à la relation commerciale.

## 17.2 Catalogue des produits vendus

Prévoir au minimum : - œufs ; - poussins d'un jour ; - poussins de
plusieurs jours ou semaines ; - poulets adultes ; - reproducteurs ; -
autres produits configurables.

Pour les poussins, enregistrer l'âge et le lot d'origine. Pour les
poulets, permettre de saisir le poids ou la catégorie de poids.

## 17.3 Commandes et réservations

Une commande peut être : - brouillon ; - réservée ; - confirmée ; -
partiellement livrée ; - livrée ; - annulée.

Champs : - client ; - date de commande ; - produit ; - quantité ; - prix
unitaire ; - montant total ; - acompte ; - reste à payer ; - date
souhaitée ; - statut ; - lot réservé ; - notes.

Une réservation doit réduire la quantité disponible à la vente, sans
diminuer le stock physique avant la livraison effective.

## 17.4 Livraisons et ventes partielles

Gérer plusieurs livraisons pour une même commande : - date ; - quantité
livrée ; - quantité restante ; - lot utilisé ; - prix final ; - personne
responsable ; - observations.

Une vente doit mettre à jour les effectifs du lot ou le stock de
produits concernés.

## 17.5 Paiements et dettes clients

Enregistrer : - paiement ; - date ; - montant ; - moyen de paiement ; -
référence facultative ; - commande ou vente concernée ; - solde restant.

Afficher les clients ayant un solde dû et l'historique des règlements.

## 17.6 Historique client

Afficher : - commandes passées ; - produits achetés ; - quantités ; -
montants ; - livraisons ; - paiements ; - dettes éventuelles ; - notes
commerciales.

------------------------------------------------------------------------

# 18. Fournisseurs, achats, dépenses et finances

## 18.1 Fournisseurs

Gérer les fournisseurs d'aliments, médicaments, vaccins, équipements,
poussins et reproducteurs.

Fiche : - nom ; - contact ; - catégorie ; - adresse ou zone ; -
historique des achats ; - notes.

## 18.2 Dépenses

Catégories initiales : - aliments ; - achat de reproducteurs ; - achat
de poussins ; - médicaments et vaccins ; - remèdes et compléments ; -
matériel et couveuses ; - électricité et eau ; - transport ; - entretien
; - main-d'œuvre ; - autres.

Pour chaque dépense : - date ; - catégorie ; - montant et devise ; -
fournisseur ; - description ; - lot ou activité concernée ; -
justificatif facultatif ; - membre ayant saisi la dépense.

Devise par défaut : FCFA (XOF), modifiable dans les paramètres si
nécessaire.

## 18.3 Recettes et rentabilité

Suivre : - ventes encaissées ; - créances clients ; - dépenses payées
; - dettes fournisseurs ; - recettes et dépenses par période ; - marge
estimée par lot ; - coût de revient par poussin ou poulet lorsque les
coûts sont suffisamment affectés.

Distinguer chiffre d'affaires, encaissement et bénéfice estimé. Ne pas
considérer une commande non payée comme un encaissement.

------------------------------------------------------------------------

# 19. Tableau de bord et indicateurs

Le tableau de bord doit être personnalisable et adapté au mobile.

## 19.1 Vue générale

Afficher : - nombre de reproducteurs actifs ; - nombre de femelles en
production ; - futures femelles en croissance ; - ponte récente ; - œufs
en stock ; - taux de remplissage de chaque couveuse ; - sessions en
cours ; - prochaines dates de mirage et d'éclosion ; - poussins
actuellement en élevage ; - mortalité récente ; - alertes sanitaires ; -
stock alimentaire ; - commandes à préparer ; - paiements en attente ; -
recettes et dépenses de la période.

## 19.2 Indicateurs de production

-   œufs pondus par jour, semaine et mois ;
-   ponte moyenne par femelle lorsque calculable ;
-   œufs incubés ;
-   fertilité estimée ;
-   taux d'éclosion ;
-   pertes embryonnaires par motif ;
-   poussins obtenus ;
-   mortalité par lot ;
-   évolution des poids ;
-   quantités vendues et conservées.

## 19.3 Filtres

Permettre de filtrer les rapports par : - période ; - couveuse ; -
session ; - lot d'œufs ; - lot de poussins ; - race ; - lignée ; -
groupe de reproduction ; - utilisateur ; - client.

------------------------------------------------------------------------

# 20. Alertes, rappels et calendrier

Prévoir un centre de notifications et un calendrier avec : - mirage à
effectuer ; - contrôle d'incubation ; - date estimée d'éclosion ; - fin
prévue d'une session ; - vaccination ou rappel ; - pesée ; - contrôle
sanitaire ; - stock faible ; - œufs stockés approchant du seuil de sept
jours ; - commande à livrer ; - paiement à relancer ; - entretien de
couveuse ; - renouvellement prévisionnel d'un reproducteur.

Chaque alerte doit être consultable, marquée comme traitée ou reportée,
et conserver son historique.

Les notifications push sont souhaitables si le navigateur et l'appareil
les prennent en charge. Prévoir également une liste d'alertes dans
l'application.

------------------------------------------------------------------------

# 21. Fonctionnement PWA et mode hors connexion

L'application doit être installable comme une PWA et adaptée aux mobiles
Android et iOS compatibles.

Exigences fonctionnelles : - interface responsive ; - navigation tactile
; - formulaires rapides ; - saisie simplifiée sur le terrain ; -
affichage lisible en extérieur ; - possibilité de consulter les données
récemment synchronisées hors connexion ; - possibilité de saisir
certaines opérations hors connexion ; - synchronisation automatique au
retour du réseau ; - indication claire de l'état : synchronisé, en
attente, échec ; - prévention des doublons lors de la synchronisation
; - gestion des conflits si deux membres modifient la même donnée ; -
aucune perte silencieuse de saisie.

Définir les opérations autorisées hors connexion. Les opérations
financières ou les changements sensibles peuvent nécessiter une
confirmation lors de la synchronisation.

------------------------------------------------------------------------

# 22. Recherche, filtres et exports

La recherche globale doit retrouver : - un animal ; - un lot ; - une
couveuse ; - une session ; - un client ; - un fournisseur ; - un
médicament ; - une dépense ; - une vente.

Prévoir des exports CSV et PDF pour : - bilan d'incubation ; - fiche de
lot ; - historique sanitaire ; - traitements ; - stocks ; - clients et
commandes ; - ventes et paiements ; - dépenses ; - bilan mensuel ou
annuel.

Les exports doivent respecter les droits d'accès et afficher la période
ainsi que la date de génération.

------------------------------------------------------------------------

# 23. Paramètres de l'exploitation

Paramètres configurables : - nom de l'exploitation ; - localisation de
l'élevage ; - devise ; - fuseau horaire ; - races ; - lignées ; - types
de lots ; - motifs de retrait des œufs ; - symptômes ; - catégories de
produits ; - seuil de stockage des œufs ; - paramètres de mirage et
d'incubation ; - rappels ; - ratios indicatifs de reproduction ; -
critères de sélection ; - seuils de stock ; - catégories de dépenses ; -
unités de mesure.

Les paramètres doivent pouvoir évoluer sans modification du code métier.

------------------------------------------------------------------------

# 24. Modèle conceptuel des données

Cette section décrit les principales entités métier et leurs relations.
Elle ne prescrit ni langage, ni framework, ni base de données.

## 24.1 Entités principales

-   **Exploitation :** espace commun des trois membres.
-   **Utilisateur :** membre et droits d'accès.
-   **JournalActivite :** historique des actions.
-   **Race :** référentiel des races.
-   **Lignee :** origine généalogique.
-   **Animal :** fiche individuelle d'un sujet.
-   **LienParente :** père, mère et descendant.
-   **GroupeReproduction :** ensemble de reproducteurs affectés
    ensemble.
-   **AffectationReproducteur :** historique d'appartenance à un groupe.
-   **EnregistrementPonte :** ponte collectée à une date.
-   **LotOeufs :** ensemble d'œufs partageant une origine et une
    période.
-   **MouvementOeuf :** collecte, stockage, transfert, incubation,
    consommation ou perte.
-   **Couveuse :** équipement et capacité.
-   **SessionIncubation :** cycle d'une couveuse.
-   **AjoutIncubation :** quantité issue d'un lot ajoutée à une date
    donnée.
-   **ControleMirage :** contrôle des œufs à une date donnée.
-   **RetraitOeuf :** retrait avec motif et stade.
-   **Eclosion :** bilan d'éclosion.
-   **LotElevage :** groupe de poussins ou de volailles.
-   **OrigineLotElevage :** liens entre lot de poussins et lots d'œufs
    d'origine.
-   **MouvementAnimal :** entrée, transfert, vente, décès, réforme.
-   **Pesee :** mesures de croissance.
-   **EpisodeSanitaire :** événement de santé.
-   **Symptome :** référentiel et observations.
-   **ProduitSanitaire :** médicament, vaccin, vitamine ou préparation.
-   **AdministrationTraitement :** utilisation d'un produit sur un ou
    plusieurs animaux.
-   **Vaccination :** opération vaccinale et rappel.
-   **Fournisseur :** fournisseur commercial ou éleveur.
-   **Aliment :** produit d'alimentation.
-   **MouvementStock :** entrée, consommation, perte et ajustement.
-   **ConsommationLot :** consommation affectée à un lot.
-   **Client :** fiche client.
-   **Commande :** demande d'achat ou réservation.
-   **LigneCommande :** produit, quantité et prix.
-   **Livraison :** livraison totale ou partielle.
-   **Paiement :** règlement reçu ou effectué.
-   **Depense :** dépense de l'exploitation.
-   **Alerte :** notification interne ou externe.
-   **SourceAlerte :** organisme ou service externe.
-   **DonneeMeteo :** observations et prévisions météo.
-   **Analyse :** résultat d'une statistique ou d'un modèle prédictif.

## 24.2 Relations essentielles

-   Une exploitation possède plusieurs utilisateurs.
-   Une exploitation possède plusieurs couveuses.
-   Une couveuse possède plusieurs sessions d'incubation.
-   Une session possède plusieurs ajouts d'incubation.
-   Un ajout provient d'un seul lot d'œufs, mais une session peut
    contenir plusieurs lots.
-   Un lot d'œufs peut être réparti entre plusieurs ajouts ou
    destinations.
-   Un ajout peut faire l'objet de plusieurs contrôles et retraits.
-   Un lot de poussins peut avoir plusieurs lots d'œufs d'origine.
-   Un animal peut être relié à un père et une mère lorsque connus.
-   Un groupe de reproduction possède plusieurs affectations de
    reproducteurs dans le temps.
-   Un épisode sanitaire peut concerner un animal ou un lot.
-   Une administration de traitement peut concerner un animal ou un
    ensemble d'animaux.
-   Un produit sanitaire peut être utilisé dans plusieurs
    administrations.
-   Un client peut avoir plusieurs commandes.
-   Une commande peut avoir plusieurs livraisons et plusieurs paiements.
-   Un lot peut être associé à plusieurs ventes partielles.
-   Chaque opération importante est liée à son auteur.

------------------------------------------------------------------------

# 25. Règles métier critiques

1.  Une session d'incubation peut recevoir des œufs sur plusieurs jours.
2.  Chaque ajout d'œufs conserve sa date et son lot d'origine.
3.  Les œufs de lots différents ne doivent jamais perdre leur
    traçabilité lorsqu'ils partagent une couveuse.
4.  Le remplacement d'un œuf est une sortie et une nouvelle entrée,
    jamais une modification de l'origine de l'œuf initial.
5.  Un œuf stocké plus de sept jours déclenche une alerte selon le seuil
    configuré et peut être marqué « réservé à la consommation
    personnelle ».
6.  Chaque retrait d'œuf doit avoir un motif et, si possible, un stade
    d'incubation.
7.  Les bilans distinguent non-fécondation et mortalité embryonnaire.
8.  Les poussins éclos deviennent un lot d'élevage traçable.
9.  Les ventes partielles diminuent le stock ou l'effectif disponible
    sans clôturer tout le lot.
10. Un reproducteur peut changer de groupe, mais ses anciennes
    affectations restent consultables.
11. Les mâles de renouvellement sont généralement achetés à l'extérieur,
    de la même race et de lignées différentes lorsque cela peut être
    vérifié.
12. Les femelles peuvent être conservées dans l'élevage ou achetées à
    l'extérieur.
13. La généalogie doit signaler les risques de parenté connus et les
    informations manquantes.
14. Les soins peuvent être enregistrés pour un seul animal ou pour un
    lot entier.
15. L'historique des produits sanitaires doit conserver les résultats
    observés sans transformer une expérience passée en prescription
    automatique.
16. Les remèdes traditionnels sont enregistrés séparément des
    médicaments vétérinaires.
17. Les alertes météo et sanitaires doivent indiquer leur source et leur
    date.
18. Les données prévisionnelles sont toujours distinguées des données
    réelles.
19. Les recettes, encaissements, commandes et bénéfices ne doivent pas
    être confondus.
20. Les actions des trois membres doivent être attribuables à leurs
    comptes.

------------------------------------------------------------------------

# 26. Parcours utilisateurs prioritaires

## 26.1 Enregistrer une ponte

1.  Ouvrir le module Ponte.
2.  Choisir la date et le groupe de reproduction.
3.  Saisir la quantité collectée.
4.  Indiquer les œufs non conformes.
5.  Choisir stockage, incubation directe ou autre destination.
6.  Enregistrer.
7.  Le stock d'œufs est actualisé.

## 26.2 Ajouter des œufs dans une couveuse

1.  Ouvrir la couveuse.
2.  Créer ou ouvrir une session.
3.  Choisir le lot d'œufs.
4.  Saisir la quantité et la date d'ajout.
5.  Vérifier l'âge des œufs et la capacité restante.
6.  Confirmer l'ajout.
7.  L'application calcule les échéances pour cet ajout.

Répéter l'opération à chaque nouvel ajout, même si la session est déjà
en cours.

## 26.3 Retirer des œufs après mirage

1.  Ouvrir la session ou l'ajout concerné.
2.  Enregistrer le contrôle.
3.  Saisir la quantité retirée.
4.  Choisir le motif : non fécond, mortalité embryonnaire, etc.
5.  Indiquer le stade ou le nombre de jours.
6.  Enregistrer.
7.  Les statistiques de la session sont mises à jour.

## 26.4 Enregistrer une éclosion

1.  Ouvrir la session et l'ajout concerné.
2.  Saisir les œufs éclos et les poussins vivants.
3.  Enregistrer les pertes éventuelles.
4.  Créer le lot d'élevage.
5.  Vérifier les origines et les quantités.

## 26.5 Enregistrer un traitement

1.  Choisir un animal ou un lot.
2.  Sélectionner ou créer un épisode sanitaire.
3.  Saisir les symptômes.
4.  Sélectionner le produit ou remède.
5.  Enregistrer les modalités d'administration.
6.  Programmer une date de suivi.
7.  À la fin, renseigner l'évolution et le résultat observé.

## 26.6 Vendre des poussins

1.  Choisir ou créer un client.
2.  Créer une commande.
3.  Sélectionner le lot et l'âge des poussins.
4.  Saisir quantité et prix.
5.  Enregistrer une réservation ou une vente.
6.  Enregistrer l'acompte éventuel.
7.  Enregistrer une ou plusieurs livraisons.
8.  Mettre à jour le stock disponible et le solde client.

------------------------------------------------------------------------

# 27. Exigences d'interface et d'expérience utilisateur

-   Priorité au mobile : les opérations quotidiennes doivent être
    rapides à effectuer sur téléphone.
-   Navigation simple, libellés compréhensibles par un éleveur.
-   Éviter les formulaires trop longs : afficher les champs
    complémentaires au besoin.
-   Utiliser des listes de choix pour les motifs et catégories
    fréquents.
-   Autoriser les notes libres lorsque la réalité ne correspond pas à
    une option prédéfinie.
-   Mettre en évidence les alertes réellement importantes.
-   Afficher les unités pour toutes les quantités.
-   Confirmer les opérations irréversibles ou sensibles.
-   Proposer une recherche rapide par numéro de lot, animal, couveuse ou
    client.
-   Présenter les graphiques avec leurs périodes et dénominateurs.
-   Ne pas surcharger le tableau de bord.
-   Prévoir une interface accessible, lisible et utilisable par les
    trois membres.

------------------------------------------------------------------------

# 28. Sécurité, confidentialité et fiabilité des données

-   Authentification individuelle.
-   Contrôle des autorisations côté serveur.
-   Protection des données de l'exploitation.
-   Sauvegardes régulières et procédure de restauration.
-   Validation des données saisies.
-   Historique des modifications sensibles.
-   Gestion robuste des synchronisations hors ligne.
-   Protection contre les doubles enregistrements.
-   Conservation des justificatifs et pièces jointes selon les droits.
-   Possibilité d'exporter les données de l'exploitation.
-   Suppression logique ou archivage des données métier importantes
    plutôt que suppression irréversible.
-   Traçabilité des changements de paramètres.

------------------------------------------------------------------------

# 29. Découpage recommandé de la réalisation

Ce découpage est fonctionnel et ne prescrit aucune technologie.

## Phase 1 --- Fondations et exploitation

-   Exploitation commune et trois comptes.
-   Rôles et journal d'activité.
-   Référentiels races et lignées.
-   Fiches reproducteurs et groupes de reproduction.
-   Ponte, lots d'œufs et stockage.
-   Gestion des couveuses et sessions.
-   Ajouts successifs et traçabilité des lots.
-   Mirage, retraits et motifs.
-   Éclosion et création des lots de poussins.

**Résultat attendu :** pouvoir gérer le cycle complet de l'œuf au
poussin avec des données fiables.

## Phase 2 --- Élevage et activité commerciale

-   Lots d'élevage.
-   Croissance et pesées.
-   Mortalités et mouvements.
-   Clients.
-   Commandes et réservations.
-   Livraisons partielles.
-   Ventes et paiements.
-   Fournisseurs, achats et dépenses.

**Résultat attendu :** connaître les effectifs, les clients, les ventes
et les dépenses.

## Phase 3 --- Santé, stocks et planification

-   Épisodes sanitaires.
-   Symptômes.
-   Bibliothèque de médicaments et remèdes traditionnels.
-   Traitements individuels et collectifs.
-   Vaccinations et rappels.
-   Alimentation et stocks.
-   Généalogie et alertes de consanguinité.
-   Plan de renouvellement des reproducteurs.
-   Calendrier et notifications.

**Résultat attendu :** mieux anticiper les besoins et suivre les
performances sanitaires et techniques.

## Phase 4 --- Analyses avancées et services externes

-   Météo et conseils de vigilance.
-   Sources officielles d'alertes sanitaires.
-   Statistiques avancées.
-   Comparaison saisonnière.
-   Détection de tendances.
-   Assistant d'analyse des symptômes.
-   Modèles prédictifs lorsque les données sont suffisantes.
-   Rapports avancés et exports.

**Résultat attendu :** transformer l'historique de l'exploitation en
outil d'aide à la décision.

------------------------------------------------------------------------

# 30. Critères d'acceptation prioritaires

L'application ne peut être considérée comme fonctionnellement prête pour
une première exploitation que si les scénarios suivants fonctionnent :

1.  Les trois membres peuvent se connecter avec leurs comptes et
    consulter les données communes.
2.  Un utilisateur peut enregistrer une ponte et créer un lot d'œufs.
3.  Les œufs peuvent être stockés puis utilisés plus tard, avec calcul
    de leur durée de stockage.
4.  Une couveuse de 56 œufs peut être créée et sa capacité restante est
    calculée.
5.  Une session peut recevoir plusieurs ajouts à des dates différentes.
6.  Chaque ajout conserve le lot d'origine et sa date.
7.  L'application refuse ou signale un dépassement de capacité.
8.  Un œuf retiré peut être enregistré comme non fécond ou comme mort
    embryonnaire, avec le stade.
9.  Un œuf remplacé conserve son historique et le nouvel œuf possède sa
    propre origine.
10. Un bilan d'incubation distingue les œufs fécondés, non fécondés,
    morts embryonnaires et éclos.
11. Une éclosion permet de créer un lot de poussins relié aux origines
    connues.
12. Un lot peut être vendu partiellement et conservé pour continuer
    l'élevage.
13. Une femelle née dans l'exploitation peut être reliée à ses parents
    et marquée comme future reproductrice.
14. Un mâle acheté à l'extérieur peut être associé à son fournisseur et
    à sa lignée déclarée.
15. Un traitement peut être enregistré sur un seul animal ou sur un lot.
16. L'historique d'un produit affiche les utilisations et les résultats
    observés.
17. Un remède traditionnel peut être enregistré sans être confondu avec
    un médicament vétérinaire.
18. Un client peut réserver des poussins, verser un acompte et recevoir
    une livraison partielle.
19. Les ventes, encaissements et soldes dus sont correctement
    distingués.
20. Les données importantes sont consultables dans les rapports et
    exports.
21. Les alertes météo et sanitaires affichent une source et une date
    lorsqu'elles sont disponibles.
22. Les opérations hors connexion prévues sont synchronisées sans
    doublons ni perte silencieuse.

------------------------------------------------------------------------

# 31. Points à confirmer avec les utilisateurs

Les éléments ci-dessous ne doivent pas bloquer la conception générale.
Ils pourront être paramétrés ou clarifiés pendant la mise en œuvre :

1.  Nom définitif de l'exploitation et de l'application.
2.  Race ou races exactes élevées et éventuelles souches.
3.  Identification individuelle des reproducteurs : bague, numéro, photo
    ou autre.
4.  Localisation exacte de l'exploitation pour les prévisions météo et
    alertes géographiques.
5.  Modèle et réglages de chaque couveuse.
6.  Organisation du stockage des œufs et conditions réellement mesurées.
7.  Durée et étapes de mirage retenues selon les races.
8.  Calendriers vaccinaux validés par le vétérinaire local.
9.  Liste des fournisseurs et éleveurs partenaires.
10. Liste des produits sanitaires et remèdes actuellement utilisés.
11. Types d'aliments et unités de stock.
12. Modes de paiement utilisés par les clients.
13. Droits précis de chacun des trois membres.
14. Objectif chiffré de femelles reproductrices à moyen terme.
15. Budget et calendrier prévisionnels pour l'achat de nouvelles
    couveuses.

------------------------------------------------------------------------

# 32. Consignes finales pour la génération de l'application

Construire une application métier cohérente, et non une juxtaposition de
formulaires indépendants.

Les modules doivent partager les mêmes identifiants et les mêmes données
de référence. Par exemple : - une vente de poussins doit être liée à un
lot d'élevage et à un client ; - un traitement doit être lié à un animal
ou à un lot et à un épisode sanitaire ; - un lot de poussins doit être
relié à ses origines d'incubation ; - une session doit être reliée à une
couveuse et à plusieurs ajouts ; - un œuf retiré doit conserver son lot,
son âge d'incubation et son motif ; - un reproducteur doit conserver sa
généalogie et son historique d'affectation.

Ne pas créer de données fictives présentées comme réelles. Si des
données de démonstration sont nécessaires, les identifier explicitement
comme exemples et permettre de les supprimer.

Ne pas imposer de stack technique : le choix technique est déjà défini
séparément par le porteur du projet. Ce document décrit exclusivement le
besoin métier, les fonctionnalités, les règles de gestion, les données
et les résultats attendus.

**Priorité absolue : la traçabilité des œufs, des ajouts successifs en
couveuse, des retraits et des lots de poussins.** C'est le cœur du
fonctionnement actuel de l'exploitation. Les autres modules doivent
ensuite s'articuler autour de ce cycle de production.
