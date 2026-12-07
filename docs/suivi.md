---
title: Suivi du projet
---

<style>
    @media screen and (min-width: 76em) {
        .md-sidebar--primary {
            display: none !important;
        }
    }

    /* Afficher seulement les semaines dans la table des matières. */
    .md-nav--secondary > .md-nav__list > .md-nav__item > .md-nav {
        display: none;
    }
</style>

# Suivi de projet

Cette page sera mise à jour chaque semaine avec les avancées, les difficultés, les choix effectués et les prochaines étapes, en lien avec les rencontres de supervision.

Chaque semaine décrit l’état du projet à cette période. Les décisions peuvent évoluer dans les semaines suivantes.

## Semaine 1 (31 août – 6 septembre)

### Objectifs de la période

- Présenter au professeur la description du projet et son cadrage
- Présenter les cas d’utilisation visés
- Discuter des technologies à utiliser pour développer l’application

### Travail réalisé

- Rédaction de la description du projet et identification des utilisateurs cibles
- Présentation des cas d’utilisation visés : sauvegarde de recettes, intégration de l’IA pour générer des recettes et aider à la planification, ainsi que planification des repas dans un calendrier
- Définition initiale de l’intégration des promotions hebdomadaires afin de recommander des recettes en fonction des rabais

### Décisions et ajustements

- Technologies retenues et confirmées avec le professeur : React Native avec TypeScript et Expo pour le mobile, Python avec FastAPI pour le backend et PostgreSQL pour la persistance
- Comparer différents modèles LLM afin de choisir la solution la plus adaptée aux besoins du projet
- Considérer un aspect communautaire, par exemple des profils utilisateurs et le partage de recettes
- Déterminer avec le coéquipier la priorité entre l’aspect recettes et l’aspect budget, promotions et liste d’épicerie

### Difficultés rencontrées

- Identifier des sources de données fiables pour les produits, les prix et les promotions
- Déterminer quel aspect de l’application doit être priorisé

---

## Semaine 2 (7–13 septembre)

### Objectifs de la période

- Rechercher des applications semblables
- Commencer le prototype de l’application

### Travail réalisé

- Analyse de deux applications similaires : AnyList et Flipp
- Création d’une première version de la maquette dans Figma
- Découverte de l’API epiceries.ca comme source potentielle de produits et de prix, qui reste à évaluer

### Décisions et ajustements

- Tester l’API epiceries.ca et évaluer la qualité de ses résultats
- Tester l’extraction des données à partir des circulaires et l’extraction web à partir des sites des magasins
- Limiter les premiers essais aux magasins Metro, Maxi et Super C afin de simplifier le démarrage

---

## Semaine 3 (14–20 septembre)

### Objectifs de la période

- Présenter au professeur une analyse des solutions existantes
- Présenter un premier prototype et l'architecture générale
- Recueillir des commentaires pour orienter le projet

### Travail réalisé

- Analyse d'applications semblables (Reebee, Mealime)
    - Ce qu'OptiMeal apporte de plus : croiser les recettes planifiées avec les rabais des épiceries
- Présentation du prototype de l'application
    - Modèle C4, niveaux 1 (contexte) et 2 (conteneurs) et niveaux 3 (composants)
- Montre la circulation des données entre l'application, le serveur et les sources externes


### Décisions et ajustements

- **Recettes** : étapes illustrées de photos pour les personnes qui
      savent peu cuisiner ; un seul mode manuel combinant la saisie et
      l'import de texte (modes 1 et 4) ; avis des utilisateurs sur la
      difficulté d'une recette
- **Prix et données** : contribution des utilisateurs par photo de reçu ;
      script qui récupère automatiquement les circulaires ; couche d'IA pour
      filtrer les résultats d'epiceries.ca ; plan de secours pour les données
- **Magasins** : lancement limité à Metro, Maxi et Super C ; les petits magasins pourront être ajoutés progressivement à la carte avec géolocalisation. Lorsque les données de prix ne sont pas accessibles, les reçus confirmés par les utilisateurs constitueront une source importante pour compléter les données
- **Utilisateurs** : profils types (étudiants, familles, passionnés de
      cuisine) ; aspect communautaire avec profils à côté des recettes ;
      historique des listes d'achats

### Difficultés rencontrées

- Recherche imprécise dans l'API d'epiceries.ca
    - Une recherche retourne tous les produits qui contiennent le mot
          cherché (ex. « lait » retourne aussi le chocolat au lait)
    - Solution envisagée : une couche d'IA pour filtrer les résultats
- Accès aux données de prix
    - Flipp et Reebee obtiennent leurs données par entente directe avec
          les détaillants, et les outils tiers qui les récupèrent sont payants
    - Nous devons combiner plusieurs sources et prévoir un plan de secours

---

## Semaine 4 (21–27 septembre)

### Objectifs de la période

- Évaluer les sources de données de prix possibles
- Tester l'extraction automatique des circulaires et des reçus

### Travail réalisé

- Essai de l'API d'epiceries.ca comme source de prix
- Extraction web avec un LLM
    - Génération d'une liste des produits les plus utilisés,
        pour couvrir le plus grand nombre de recettes
    - Essai de récupération de leurs prix sur le web avec ChatGPT
- Extraction des circulaires
    - Script Python qui cherche les circulaires PDF sur les sites des
      magasins, les télécharge et en extrait les produits et les prix
      avec l'API Gemini (utilisée pour les tests)
- Extraction des reçus
    - La même méthode a été testée sur des photos de reçus

### Décisions et ajustements

- Pour le lancement, limitation à trois magasins (Maxi, Metro, Super C) afin de faciliter le travail ; d’autres magasins pourront être ajoutés progressivement. Les reçus confirmés par les utilisateurs aideront à compléter les données de prix lorsque l’accès aux données des petits magasins est limité
- Les circulaires PDF ne seront pas la source principale, à cause des
    problèmes d'exactitude et de disponibilité
- Méthode retenue pour récupérer les données : extraction web avec ChatGPT ; les reçus confirmés par les utilisateurs compléteront les données manquantes
- Les promotions récupérées et stockées dans la base de données devront être exactes à au moins 99 %
- Plan B : OpenCV et pytesseract pour extraire le texte des photos
    au lieu de Gemini

### Difficultés rencontrées

- **epiceries.ca** : résultats incomplets (parfois un seul ingrédient
      d'un seul magasin) et filtre peu fiable
- **Circulaires PDF** :
        - plusieurs produits souvent regroupés sous un même prix
        - lien de téléchargement du PDF pas toujours disponible
        - extraction pas exacte à 100 %
- **Extraction avec ChatGPT** : données correctes, mais traitement très
      lent (environ 8 minutes pour 5 produits dans 3 magasins)

---

## Semaine 5 (28 septembre – 4 octobre)

### Objectifs de la période

- Poursuivre les essais de collecte de prix
- Tester OpenCV et Tesseract pour les photos de reçus
- Préparer la structure de la base de données

### Travail réalisé

- Collecte et vérification des produits, des prix et des promotions Maxi avec Apify
- Regroupement des données Maxi dans le même format que l’échantillon Super C
- Ajout de la consultation du catalogue dans le serveur
- Essais de lecture des reçus avec Apple Vision et Tesseract + OpenCV ; vérification des prix sur quatre reçus Maxi et Metro
- Préparation du modèle de base de données ; PostgreSQL reste à mettre en place

### Décisions et ajustements

- Utiliser Apify pour les données Maxi
- Poursuivre l’extraction web avec un modèle IA pour Metro et Super C
- Ne plus utiliser épiceries.ca ni poursuivre l’extraction des circulaires PDF comme source de données
- Conserver Apple Vision pour Mac et Tesseract + OpenCV comme solution pour Windows, à tester sur PC

### Difficultés rencontrées

- Certaines recherches Apify retournent des produits proches de ceux demandés ; une vérification reste nécessaire
- Un rabais du reçu Metro est encore mal lu par Apple Vision
- La lecture des reçus sur Windows et pour Super C reste à vérifier ; les essais actuels ont été réalisés sur Mac

### Prochaines étapes

- Développer et évaluer la collecte web pour Metro et Super C
- Reproduire les essais de reçus sur Windows et ajouter un reçu Super C
- Mettre en place PostgreSQL et commencer la connexion entre le mobile et le serveur

---

## Semaine 6 (5 octobre - 11 octobre )

### Objectifs de la période

- Explorer une autre méthode de récupération des données Maxi
- Compléter les échantillons de produits des trois enseignes

### Travail réalisé

- Essai de récupération directe des données Maxi via PC Express sur cinq produits retrouvés à partir des codes d’un reçu
- Récupération réussie des noms, formats et prix des cinq produits ; les codes et les prix correspondent à l’échantillon du reçu
- Ajout d’un échantillon de 31 produits Metro au format JSON, comme pour Super C

### Décisions et ajustements

- Demander l’avis du professeur avant de poursuivre la piste PC Express, notamment sur les conditions d’utilisation des données
- Conserver Apify comme source Maxi retenue en attendant cet avis

### Difficultés rencontrées

- La recherche automatisée des produits sur le site Maxi est bloquée ; les liens ont été retrouvés manuellement pour l’essai
- Le fonctionnement de la récupération directe dans la durée reste à évaluer

### Prochaines étapes

- Recueillir l’avis du professeur sur la piste PC Express
- Valider les échantillons Metro et Super C et poursuivre l’étude de leur collecte
- Mettre en place PostgreSQL et commencer la connexion entre le mobile et le serveur


---

## Semaine 7 (12 octobre - 18 octobre)

### Objectifs de la période

- Mettre en place PostgreSQL et la connexion entre le serveur et la base
- Développer la page Recettes : serveur et application mobile
- Permettre aux utilisateurs de créer un compte et de gérer leurs propres recettes

### Travail réalisé

- **Base de données**
    - Mise en place de PostgreSQL sur Supabase
    - Gestion du schéma avec Alembic : chaque modification de la base est une migration versionnée dans Git
    - Première table `ingredient` (31 ingrédients) et import rejouable sans doublons
- **Serveur**
    - Tables des recettes (`recipe`, `recipe_ingredient`, favoris, difficulté et étiquettes)
    - Routes `/api/v1/recipes` : liste avec recherche, détail, création, modification, suppression et favoris
    - Import des recettes initiales
    - Comptes utilisateurs avec Supabase Auth et profil
    - Photos des recettes dans Supabase Storage
- **Application mobile**
    - Liste des recettes avec recherche et filtres (Toutes, Favoris, Rapides)
    - Détail d'une recette : ingrédients, étapes, temps et portions
    - Ajout et modification d'une recette en saisie manuelle
    - Connexion, création de compte et page de profil

### Décisions et ajustements

- Toute modification de la base passe par une migration Alembic, et non par l'interface de Supabase
- L'application ne lit jamais directement la base : elle passe par l'API du serveur
- Les ingrédients des recettes utilisent les mêmes identifiants que le catalogue des produits, pour relier ensuite recettes et promotions
- Chaque utilisateur ne peut modifier que ses propres recettes et photos

### Difficultés rencontrées

- Validation des recettes : quantités et unités cohérentes (g, ml, unité) et ingrédients existants dans le catalogue
- Import des recettes rejouable sans créer de doublons ni écraser les modifications
---

## Semaine 8 (19 octobre - 25 octobre)

### Objectifs de la période

- Appliquer les remarques du professeur sur le format des données de prix
- Développer la page Promos : serveur et application mobile
- Ajouter les promotions dans la base de données

### Travail réalisé

- **Données des trois magasins**
    - Ajout du prix en promotion (`PrixPromo`), de la date de récupération (`DateRecuperation`) et d'un numéro de catégorie (8 catégories communes)
    - Regroupement dans un catalogue commun de 31 ingrédients et 93 produits
- **Serveur**
    - Route `/api/v1/offers` : filtres par magasin, ingrédient, catégorie et date
    - Migration Alembic (tables `category` et `product_offer`) et import rejouable sans doublons
    - Lecture des offres dans PostgreSQL
- **Application mobile**
    - Écran Promos selon la maquette Figma : recherche, filtre par magasin, rabais en pourcentage
    - Détail d'une promotion : prix promo, prix régulier, prix au kilo, dates de validité, lien vers le magasin
    - Écran « Cuisiner avec les promos » : recettes dont des ingrédients sont en promotion

### Décisions et ajustements

- Séparer le prix de base (`Prix`) et le prix en promotion (`PrixPromo`), sans estimer de prix régulier
- Développer d'abord la page Promos avec les fichiers JSON, puis la brancher sur PostgreSQL
- Créer des tables séparées pour les promotions, reliées aux ingrédients existants sans modifier les tables des recettes
- Relier les recettes et les promotions par l'ingrédient, pour proposer « Cuisiner avec les promos »
- Afficher seulement les promotions en cours à la date du jour

### Difficultés rencontrées

- Connexion du téléphone au serveur en Wi-Fi (pare-feu Windows, adresse IP qui change selon le réseau) ; solution de secours par câble USB
- Données de test anciennes : la plupart des promotions étaient déjà terminées

---

## Semaine 9 (26 octobre – 1er novembre)

### Objectifs de la période

- Compléter l’intégration des comptes, des recettes et des promotions
- Permettre la consultation sans compte et demander la connexion pour les actions personnelles
- Intégrer le calendrier des repas et vérifier les nouveaux parcours (flux d'utilisation)

### Travail réalisé

- **Comptes**
    - Mode visiteur et connexion à la demande pour les actions personnelles
    - Suppression du compte depuis les paramètres, avec confirmation et nettoyage des photos
- **Recettes**
    - Organisation en Découvrir, Mes recettes et Favoris, avec recherche et filtres dans chaque section
    - Partage public ou privé depuis le formulaire et le détail de la recette
    - Formulaire avec nom et photo obligatoires, quantité séparée de l’unité
- **Promotions et circulaires**
    - Ajout des photos de produits et actualisation des promotions
    - Consultation des circulaires dans l’application
- **Calendrier**
    - Intégration du calendrier hebdomadaire : recettes ou notes, portions, déplacement, duplication et restes
    - Conservation des repas après suppression d’une recette et affichage « Recette indisponible » lorsque l’accès est perdu
- **Vérifications**
    - Essais des nouveaux parcours sur iOS et des scénarios de partage
    

### Décisions et ajustements

- Garder les recettes privées par défaut ; seul le propriétaire peut les publier ou les rendre privées
- Limiter les recettes accessibles dans le calendrier aux recettes publiques et à celles du compte
- Conserver le bucket public de photos pour le prototype ; reporter la séparation privé/public du stockage à la fin du prototype

### Difficultés rencontrées

### Prochaines étapes

- Développer les instantanés historiques des plans et les listes d’épicerie
- Développer onglet Accueil


---

## Semaine 10 (2 – 8 novembre)

### Objectifs de la période

- Ajouter la notation des recettes et l’intégrer aux parcours existants.
- Vérifier la persistance, les droits d’accès et le classement des recettes.

### Travail réalisé

- **Notation des recettes**
    - Évaluation des recettes publiques d’autres auteurs selon trois critères : Goût, Fiabilité et Facilité, chacun noté de 1 à 5.
    - Formulaire avec une introduction, puis chaque critère, sa question et les étoiles ; modification et suppression de son évaluation.
    - Affichage de la moyenne réelle et du nombre d’évaluations dans le détail et sur les cartes, y compris dans les recettes associées aux promotions.
    - Tri « Mieux notées » calculé côté serveur avant pagination, avec ajustement selon le nombre d’avis ; tris alternatifs pour retrouver les nouvelles recettes.
- **Versions et accès**
    - Une modification des ingrédients, des étapes, des portions ou des durées ouvre une nouvelle version à évaluer ; les anciens votes sont conservés mais exclus de la moyenne courante.
    - Les changements de nom, de photo ou de visibilité conservent les évaluations de la version courante.
    - Refus de l’autoévaluation, connexion requise pour voter et contrôle de l’accès aux recettes privées.

- **Extraction des reçus**
    - Ajout du profil Super C : rayons, poids net, consignes et corrections de prix, avec séparation des rabais informatifs.
    - Amélioration de la lecture des colonnes et des gros totaux avec Vision et Tesseract.

- **Onglet Recettes**
    - Cartes compactes ouvrant le détail, avec durée, portions, nombres d’ingrédients et d’étapes, note et nombre d’avis.
    - Ajout et retrait des favoris depuis le cœur sur la photo ; filtres illustrés et nouveau filtre Faciles lié aux évaluations.
    - Formulaire allégé, messages des champs obligatoires plus visibles et moyennes Goût, Fiabilité et Facilité en trois colonnes avec icônes. Derniers ajustements confirmés fonctionnels sur téléphone le 5 novembre ; plateforme non précisée.
    - Publication désormais définitive : une recette publique ne peut plus être supprimée ni rendue privée. Après suppression du compte, elle reste accessible dans Découvrir et les calendriers, avec sa photo, sans lien avec l’ancien compte. Base Supabase mise à jour ; confirmation globale des derniers ajustements sur téléphone.
    - Ajout des unités tasse (250 ml), cuillère à table (15 ml) et cuillère à thé (5 ml), avec quantités décimales. Le formulaire utilise un sélecteur compact ouvrant une liste avec le choix courant coché. Tests locaux réussis et base Supabase mise à jour ; confirmation globale des derniers ajustements sur téléphone.

### Décisions et ajustements

- Calculer la note globale avec les poids Goût 40 %, Fiabilité 40 % et Facilité 20 %.
- Utiliser une moyenne bayésienne pour le tri, avec une référence initiale de 4/5 et un poids de 20 avis.
- Conserver un formulaire court et ne pas ajouter de commentaires écrits pour cette première intégration.
- Retirer le choix de difficulté par l’auteur ; la facilité est évaluée par les autres utilisateurs. Le filtre Faciles retient une moyenne d’au moins 4/5 pour la version courante.
- Afficher Mes recettes de la création la plus récente à la plus ancienne, sans sélecteur de tri.

### Limites et prochaines étapes

- Poursuivre l’historique stable des plans, les listes d’épicerie et l’onglet Accueil ; les modes IA, estimations et contributions restent prévus.

---

## Semaine 11 (9 – 15 novembre)

### Objectifs de la période

- Commencer les listes d’épicerie enregistrées dans le compte.
- Compléter les informations de durée des recettes et les conditions des promotions.

### Travail réalisé

- Ajout des durées par étape dans les recettes et calcul de la durée totale.
- Prise en compte des promotions limitées aux premières unités, avec un prix distinct après la limite.
- Mise en place des listes privées : création manuelle ou à partir du calendrier, modification des articles et sauvegarde sur le serveur.

### Décisions et ajustements

- Conserver une liste créée depuis le calendrier indépendamment des changements ultérieurs des repas.
- Garder les prix et formats manquants explicitement signalés, sans inventer de valeurs.

### Prochaines étapes

- Compléter la comparaison des prix, le suivi des achats et les accès depuis l’Accueil et le Calendrier.
- Compléter onglet Accueil.
- Vérifier les nouveaux parcours sur appareils.

---

## Semaine 12 (16 – 22 novembre)

### Objectifs de la période

- Relier la création des listes, les prix par magasin et le suivi des courses.
- Intégrer les modèles de listes, l’historique et les accès depuis les autres onglets.
- Compléter onglet Accueil.

### Travail réalisé

- **Listes d’épicerie** : création de listes d’articles sans prix ou de produits précis, et génération depuis le calendrier avec comparaison des prix par magasin ou panier Le moins cher.
- **Courses** : suivi des achats partiels et recalcul des prix du reste à acheter, en conservant les achats déjà effectués.
- **Organisation** : sauvegardes réutilisables, conservation des listes terminées en base, listes récentes en cours sur l’Accueil et accès depuis le Calendrier.
- **Vérifications** : tests du backend et du mobile, vérification TypeScript et génération des versions iOS et Android ; les essais complets sur appareils restent à consigner.
- **Accueil** : aperçu compact des deux prochains repas du jour ou du lendemain, listes en cours et promotions suivies ; les repas passés sont masqués.
- **Recettes** : création manuelle guidée en cinq étapes, lecture des photos adaptée au navigateur et classement Petit budget selon le coût connu des ingrédients utilisés.
- **Préférences** : confirmation simplifiée de Ne plus suggérer et accès à Rétablir depuis le menu du compte.

### Décisions et ajustements

- Calculer les quantités et les prix sur le serveur, en arrondissant au nombre de produits à acheter.
- Demander un compte et une connexion au serveur pour utiliser les listes ; retirer la synchronisation hors connexion.
- Recalculer les prix uniquement sur demande, en conservant les achats enregistrés.
- Conserver les listes terminées en base, sans accès à l’historique depuis l’index actuel ni consultation des anciennes versions d’une même liste.
- Le 17 novembre, réduire le périmètre pour nous concentrer sur la stabilisation du socle actuel et les tests utilisateurs. Abandonner les modes IA, la gestion avancée du budget, l’historique stable des plans et des prix, les estimations statistiques et la contribution par reçu. L’historique des listes terminées et les outils de lecture locale des reçus sont conservés.

### Prochaines étapes

- Stabiliser l’application et valider les parcours complets sur iOS et Android pour commencer les tests utilisateurs.
- Préparer les scénarios de tests utilisateurs, recueillir les retours et corriger les problèmes prioritaires.

---

## Semaine 13 (23 – 29 novembre)

### Objectifs de la période

- Poursuivre la stabilisation des listes et de l’affichage sur les différents appareils.
- Vérifier la conservation des besoins dont le prix est inconnu.

### Travail réalisé

- **Listes d’épicerie** : les listes créées depuis le calendrier conservent tous les ingrédients nécessaires, même sans produit ou prix compatible avec le magasin choisi. Une liste peut être créée même si aucun prix n’est connu ; les besoins restent modifiables et cochables sans montant.
- **Prix incomplets** : montants sans ~, en brun italique dans Listes et Accueil lorsque le chiffrage est incomplet ; les cartes d’Accueil reprennent le bleu des produits et le vert des items et indiquent les articles sans prix. Les quantités dans des unités incompatibles restent distinctes et sans prix calculé.
- **Affichage** : adaptation des onglets, boutons et panneaux aux marges de sécurité, aux textes agrandis et aux petits écrans ; correction de l’espace sous les en-têtes des listes.
- **Utilisation des listes** : libellés Items et Listes favorites, remplacement de Terminer par une suppression avec confirmation, et résumé réservé aux listes de produits. Les ajouts sont enregistrés dans l’ordre pendant que la saisie continue ; une erreur permet une reprise manuelle. Les filtres magasins défilent horizontalement, les suggestions se ferment après validation avec un retour bref, et l’ajout et le cochage réagissent immédiatement à l’écran pendant leur sauvegarde. Le retrait demande une confirmation et attend la réponse du serveur.
- **Accès aux listes** : actions par glissement dans les listes récentes pour les favoris, l’épinglage et la suppression confirmée ; l’Accueil présente toutes les listes épinglées dans un carrousel Mes listes. Le fonctionnement de l’onglet Listes et des parcours liés est confirmé après essais le 28 novembre ; la plateforme et les scénarios détaillés ne sont pas précisés.
- **Calendrier → Épicerie** : comparaison simultanée des quatre prix et bouton de création fixe ; chaque création enregistre une copie indépendante avec le scénario choisi, même pour une semaine déjà utilisée. Le résumé supérieur regroupe le montant et les compteurs, avec les libellés Sous-total estimé ou Sous-total connu. La génération et les derniers ajustements d’affichage sont confirmés après essais le 29 novembre.

### Décisions et ajustements

- Conserver les besoins sans prix et distinguer les chiffrages incomplets par le brun italique dans Listes et Accueil, et par le libellé Sous-total connu dans le calendrier.
- Garder les achats et leurs prix enregistrés lors des recalculs, sans inventer de conversion entre unités incompatibles.

### Prochaines étapes

- Compléter le relevé des essais par plateforme, notamment pour les listes sans prix, l’affichage, l’Accueil et les exclusions d’ingrédients.
- Rejouer les parcours complets, y compris les erreurs réseau et les changements de compte, et consigner les résultats par plateforme.
- Préparer les scénarios de tests utilisateurs, recueillir les retours et corriger les problèmes prioritaires.
- Finaliser la synthèse, le rapport et la démonstration à partir des résultats obtenus.

---

## Semaine 14 (30 novembre – 6 décembre)

### Objectifs de la période

- Poursuivre la correction des problèmes rencontrés dans les listes d'épicerie.
- Fiabiliser la sauvegarde et le retrait des listes favorites.

### Travail réalisé

- **Vue Épicerie** : choix d’une période depuis le calendrier, sélection de dates avec les points des repas et conservation de la dernière période par compte. Résumé limité aux magasins et articles sans prix, marqueur d’avertissement brun sur fond blanc, photos des produits et consultation des plats concernés au toucher. La période se modifie au crayon ; le fonctionnement de ces ajouts est confirmé après essais le 4 décembre.

- **Tests utilisateurs** : début des essais et premiers ajustements des listes : produits en vert et items en bleu, signe ≈ devant les montants incomplets sans italique, message Liste complète pendant deux secondes après la dernière coche, options écrites par appui long et confirmation de l’épinglage avec possibilité d’annulation. Regroupement des œufs et produits laitiers dans une catégorie commune.

- **Calendrier** : remplacement du bouton d’aperçu par une pastille flottante qui se réduit au défilement, jours passés de la semaine courante repliables et accès au jour choisi avec défilement et surbrillance. Simplification de l’ajout de plusieurs plats avec choix du repas, recherche et favoris ; retrait de la saisie de notes du panneau.

- **Accueil et Promos** : tous les repas du jour restent visibles jusqu’à minuit, avec des cartes adaptées à leur nombre. Réutilisation temporaire des résultats des promotions et idées repas pendant leur rechargement, états vides plus précis et fond menthe commun aux écrans.

- **Fiabilité des listes** : correction de la confirmation qui restait affichée après suppression, confirmée après essai sans plateforme précisée. Le cœur reconnaît les besoins déjà sauvegardés et permet de retirer la favorite ; une sauvegarde identique retrouve la copie existante. Le message générique sur les ingrédients exclus est masqué, en conservant leur gestion depuis le compte.


### Décisions et ajustements

- Comparer les articles et leurs quantités pour reconnaître une liste déjà sauvegardée ; cocher un achat ou actualiser les prix ne doit pas créer une nouvelle favorite.
- Permettre une nouvelle sauvegarde lorsque les besoins changent, sans effacer les anciennes copies.

### Prochaines étapes

- Poursuivre les tests utilisateurs et consigner les résultats détaillés sur iOS et Android.
- Finaliser la synthèse, le rapport et la démonstration à partir des résultats obtenus.

*Dernière mise à jour : 7 décembre 2026*
