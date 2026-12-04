<h1 align="center">OptiMeal</h1>

<p align="center">
  Planifier ses repas et préparer sa liste d’épicerie selon son budget.
</p>

Nous développons OptiMeal dans le cadre du cours IFT3150 à l’Université de Montréal. L’idée est de réunir les recettes, les repas de la semaine et les prix des épiceries au même endroit pour faciliter la préparation des courses.

L’application permet de créer ses recettes, de choisir ses portions et de planifier les repas de la semaine. Elle permet de choisir la période de courses et regroupe ensuite les ingrédients dans une liste d’épicerie, compare les prix disponibles par magasin et permet de suivre les achats.


## Technologies

- **Mobile :** React Native · TypeScript · Expo, pour iOS et Android
- **Backend :** Python · FastAPI
- **Données :** PostgreSQL et Supabase Storage
- **Documentation :** Zensical · GitHub Pages

## Statut actuel

Éléments réalisés :

- Comptes, profil et mode visiteur.
- Recettes personnelles avec création guidée en cinq étapes, recherche, filtres, publication et favoris.
- Évaluations des recettes et classement par notes ou par coût estimé avec Petit budget.
- Calendrier hebdomadaire des repas et aperçu d’épicerie pour une période au choix.
- Accueil avec les repas à venir, les listes épinglées et les promotions suivies.
- Listes d’épicerie d’items ou de produits, ajout par recherche et suivi des achats.
- Création de listes indépendantes depuis le calendrier, comparaison des quatre scénarios de prix et listes favorites réutilisables.
- Promotions et consultation des circulaires.
- Catalogue commun des produits et ingrédients.
- Collecte Maxi et lecture locale des reçus.
- Documentation et site de suivi.

À développer ou à compléter :

- Poursuite des tests utilisateurs, corrections prioritaires et validation détaillée sur iOS et Android.
- Collecte automatisée Metro et Super C.
- Préférences de compte et recommandations économiques.
- Validation complète sur iOS et Android.

## Installation

Pour lancer le backend et la documentation en local : **Python 3.11+** et **Git**.

macOS / Linux :

```bash
git clone https://github.com/EnzoT454/OptiMeal.git
cd OptiMeal
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

Windows (PowerShell) :

```powershell
git clone https://github.com/EnzoT454/OptiMeal.git
cd OptiMeal
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

Sur Windows, si PowerShell bloque l’activation, utiliser directement `.\.venv\Scripts\python.exe` à la place de `python` dans les commandes suivantes, y compris l’installation des dépendances.

## Lancer le backend

Depuis la racine du projet, avec l’environnement virtuel activé, la commande est identique sur macOS, Linux et Windows (PowerShell) :

```text
python -m uvicorn backend.app.main:app --reload --port 8001
```

L’API est accessible sur `http://localhost:8001`, avec sa documentation interactive sur `http://localhost:8001/docs`.

Pour exposer une collecte, définir `CATALOG_IMPORT_PATH` dans le même terminal avant de démarrer le backend. Remplacer `<collecte>` par le nom du dossier contenant le fichier `catalog.json`.

macOS / Linux :

```bash
export CATALOG_IMPORT_PATH="data/catalog/maxi/<collecte>/catalog.json"
```

Windows (PowerShell) :

```powershell
$env:CATALOG_IMPORT_PATH = "data/catalog/maxi/<collecte>/catalog.json"
```

Sans collecte configurée, `/health` fonctionne et les routes historiques
`/catalog` et `/catalog/offers` renvoient une erreur 503. La route
`/api/v1/ingredients` charge le catalogue JSON commun. `/api/v1/offers` et son
détail lisent ce JSON par défaut, ou PostgreSQL avec `OFFERS_SOURCE=database`
dans `backend/.env`, sans repli sur JSON si la base est indisponible.
`/api/v1/recipes` et son détail lisent PostgreSQL : configurer la connexion,
appliquer les migrations et lancer les imports avant de les consulter.
Le [guide des contrats](backend/docs/CONTRACTS.md) décrit leurs formats,
filtres et limites utilisés par les deux onglets.

Le [guide des migrations](backend/docs/MIGRATIONS.md) décrit la création du
référentiel d’ingrédients, les tables des recettes et leurs imports rejouables.
Le [guide PostgreSQL/Supabase](backend/docs/SUPABASE.md) explique la connexion
optionnelle configurée dans `backend/.env`. `/health/db` vérifie la base par
une lecture simple. Les tables des catégories et offres et leur import sont
également disponibles. `/api/v1/circulars` lit les informations en base et
renvoie les liens publics des pages hébergées dans Storage. Le
[guide backend](backend/README.md#promos-et-circulaires-de-la-semaine)
explique la mise à jour des offres et l’import des circulaires PDF.

Le [guide du backend](backend/README.md) détaille les routes disponibles et les limites des données. Une [collection Postman](backend/postman/OptiMeal.postman_collection.json) permet aussi d’essayer les requêtes.

## Lancer le frontend (Mobile)

Installer **Node.js et npm**. La version Node retenue pour l’équipe est
**22.23.3**, indiquée dans `mobile/.nvmrc` ; Expo exige une version compatible
à partir de 22.13. Sélectionner Node 22 avant l’installation, puis, depuis la racine du projet :

```bash
cd mobile
npm ci
```

`mobile/package.json` et `mobile/package-lock.json` sont suivis dans Git.
Après récupération des changements de dépendances, utiliser `npm ci` pour
réinstaller les versions du verrouillage. Chaque développeur conserve ses
propres `node_modules/`, `.venv/` et fichiers `.env`, exclus de Git.

Copier `mobile/.env.example` vers `mobile/.env` et renseigner l’adresse de
l’API ainsi que les deux valeurs publiques Supabase. Sur un téléphone,
`EXPO_PUBLIC_API_URL` doit utiliser l’adresse IP locale de l’ordinateur,
par exemple `http://192.168.1.10:8001`. Le téléphone et l’ordinateur doivent
être sur le même réseau. Démarrer le backend dans un autre terminal, depuis
la racine avec l’environnement Python activé :

```text
python -m uvicorn backend.app.main:app --reload --host 0.0.0.0 --port 8001
```

Pour installer l’application de développement sur un téléphone connecté en
USB, lancer depuis `mobile/` la commande correspondant à la plateforme :

```bash
# iOS (macOS avec Xcode)
npm run ios -- --device

# Android (avec Android Studio et son SDK)
npm run android -- --device
```

Ces commandes compilent l’application et lancent Expo. Aux lancements
suivants, depuis `mobile/` :

```bash
npm start -- --dev-client
```

Scanner le QR code pour ouvrir l’application installée. Le [guide mobile](mobile/README.md)
détaille la configuration, les prérequis sur téléphone et le lancement sur simulateur.

### Sur ordinateur avec un format de téléphone

La version web permet de consulter l’application dans Chrome et de choisir
les dimensions d’un iPhone, d’un Samsung Galaxy ou d’un autre appareil.
Les dépendances et les valeurs publiques Supabase doivent être configurées
comme indiqué ci-dessus. Dans `mobile/.env`, utiliser pour le navigateur :

```dotenv
EXPO_PUBLIC_API_URL=http://localhost:8001
```

Dans un premier terminal, depuis la racine avec l’environnement Python activé :

```text
python -m uvicorn backend.app.main:app --reload --host 0.0.0.0 --port 8001
```

Dans un deuxième terminal, depuis la racine :

```bash
cd mobile
npm run web
```

Ouvrir l’adresse indiquée par Expo, généralement `http://localhost:8081`,
dans Chrome. Pour choisir le format d’écran :

1. Ouvrir les outils développeur avec **⌘ + ⌥ + I** sur Mac ou **Ctrl + Maj + I** sur Windows/Linux.
2. Activer la barre d’outils des appareils avec **⌘ + Maj + M** sur Mac ou **Ctrl + Maj + M** sur Windows/Linux.
3. Dans **Dimensions**, choisir un iPhone ou un Samsung Galaxy. Le choix **Edit / Modifier** permet d’afficher d’autres modèles ; **Responsive** permet de saisir une largeur et une hauteur.

Cet aperçu reproduit les dimensions d’écran de la version web. Les parcours
natifs doivent aussi être vérifiés sur simulateur, émulateur ou téléphone.
Voir le [guide du mode appareil de Chrome](https://developer.chrome.com/docs/devtools/device-mode/).

### Sur simulateur iPhone ou émulateur Android

Garder le backend lancé dans son terminal. Depuis `mobile/`, sur macOS avec
Xcode et un simulateur iOS installé :

```bash
npm run ios -- --device
```

Choisir un simulateur iPhone dans la liste proposée. Pour Android, créer et
démarrer un appareil virtuel dans le gestionnaire d’appareils d’Android Studio,
puis lancer depuis `mobile/` :

```bash
npm run android -- --device
```

Choisir l’émulateur démarré. L’adresse de l’API dans `mobile/.env` dépend de
l’appareil utilisé :

| Appareil | `EXPO_PUBLIC_API_URL` |
| --- | --- |
| Navigateur ou simulateur iPhone sur le Mac | `http://localhost:8001` |
| Émulateur Android standard d’Android Studio | `http://10.0.2.2:8001` |
| Téléphone physique sur le même réseau | `http://<IP-locale-de-l’ordinateur>:8001` |

Après une modification de `mobile/.env`, arrêter Expo et relancer la commande
correspondant au mode utilisé.

## Tests

Backend, depuis la racine avec l’environnement virtuel activé :

```text
python -m pytest backend/tests -q
```

Les tests PostgreSQL nécessitent une base locale jetable configurée avec
`OPTIMEAL_TEST_DATABASE_URL` ; ils sont ignorés si elle n’est pas définie.
Voir le [guide des tests PostgreSQL](backend/docs/MIGRATIONS.md#tests).

Mobile, depuis `mobile/` :

```bash
npm run lint
npm run typecheck
npm test
```

Le [guide mobile](mobile/README.md) décrit les essais sur téléphone.

## Structure du projet

Voici les principaux fichiers et dossiers actuels. Certains fichiers réservés à de futurs traitements sont encore des squelettes ; leur présence ne signifie pas que ces traitements sont disponibles.

```text
OptiMeal/
├── README.md                         # Présentation du projet et démarrage
├── README-fonctionnement.md          # Explication des composants, fichiers et flux de données
├── requirements.txt                  # Bibliothèques Python à installer
├── Pipfile                           # Ancienne configuration d’installation de Zensical
├── .gitignore                        # Fichiers et dossiers que Git doit ignorer
├── zensical.toml                     # Configuration du site de suivi
├── .github/workflows/                # Vérifications lancées automatiquement sur GitHub
│   ├── backend.yml                   # Lance les tests Python
│   ├── mobile.yml                    # Vérifie TypeScript et génère les bundles iOS/Android
│   └── docs.yml                      # Construit le site et le publie depuis main
├── backend/                          # Serveur et traitements de l’application
│   ├── README.md                     # Guide de développement du backend
│   ├── app/                          # Code du serveur et des composantes métier
│   │   ├── main.py                   # Démarre FastAPI et ajoute les routes
│   │   ├── config.py                 # Lit les paramètres du serveur
│   │   ├── database.py               # Moteur PostgreSQL et sessions par requête
│   │   ├── security.py               # Validation des jetons auprès de Supabase Auth
│   │   ├── accounts/                 # Identité Supabase et profil minimal
│   │   │   ├── router.py             # Identité, profil et suppression du compte connecté
│   │   │   ├── deletion.py           # Nettoyage Storage puis suppression Supabase Auth
│   │   │   ├── schemas.py            # Contrats identité et profil minimal
│   │   │   ├── models.py             # Profil lié à auth.users (géré par Supabase)
│   │   │   └── service.py            # Création idempotente et lecture du profil
│   │   ├── follows/                  # Produits suivis par compte
│   │   │   ├── router.py             # Lecture, ajout et retrait des suivis
│   │   │   ├── schemas.py            # Contrats des produits suivis
│   │   │   ├── models.py             # Table product_follow
│   │   │   └── service.py            # Persistance et contrôle du compte
│   │   ├── recipes/                  # Lectures, recettes personnelles et favoris
│   │   │   ├── router.py             # Lectures, écritures personnelles et favoris
│   │   │   ├── schemas.py            # Contrats des recettes, ingrédients et étapes
│   │   │   ├── models.py             # Modèles Recipe, RecipeIngredient et Favorite
│   │   │   ├── service.py            # Lectures, mutations et autorisations des recettes
│   │   │   ├── budget.py             # Coût interne des quantités utilisées pour Petit budget
│   │   │   └── seed_import.py        # Import transactionnel et rejouable des recettes
│   │   ├── planning/                 # Calendrier privé des repas
│   │   │   ├── router.py             # Routes /api/v1/plans et entrées de repas
│   │   │   ├── schemas.py            # Repas, notes, portions et changements
│   │   │   ├── models.py             # Table MealPlanEntry
│   │   │   └── service.py            # Lecture par semaine et mutations privées
│   │   ├── shopping_lists/           # Listes privées persistantes, copies du calendrier et édition mobile
│   │   │   ├── router.py             # Routes privées des listes et aperçus du calendrier
│   │   │   ├── schemas.py            # Contrats des listes, besoins et achats
│   │   │   ├── contracts.py          # Registre et exemples exportés
│   │   │   ├── models.py             # Tables privées des listes, articles et achats
│   │   │   └── service.py            # Mutations manuelles, isolation et commandes rejouables
│   │   ├── common/                   # Contrats, routes et conversions partagés
│   │   │   ├── public_router.py      # Routes ingrédients, offres et circulaires
│   │   │   ├── public_data.py        # Prépare le catalogue JSON et les offres PostgreSQL
│   │   │   ├── contracts.py          # Pagination, erreurs et conventions partagées
│   │   │   ├── prices.py             # Futurs calculs de prix et de fourchettes
│   │   │   └── units.py              # Conversions certaines et fractions de portions
│   │   ├── catalog/                  # Produits, prix et correspondances
│   │   │   ├── router.py             # Permet de consulter le catalogue dans l’API
│   │   │   ├── schemas.py            # Définit et vérifie le format du catalogue
│   │   │   ├── common_catalog.py     # Assemble les catalogues des trois enseignes
│   │   │   ├── common_schemas.py     # Contrats du catalogue commun, ingrédients et offres
│   │   │   ├── ingredient_import.py  # Import transactionnel et rejouable des ingrédients
│   │   │   ├── models.py             # Tables Ingredient, Category, ProductOffer et Circular
│   │   │   ├── offer_import.py       # Import des catégories et offres
│   │   │   ├── circulars.py          # Conversion des PDF et accès aux images Storage
│   │   │   ├── service.py            # Futures règles du catalogue en base
│   │   │   ├── formats.py            # Interprète les formats et vérifie les codes-barres
│   │   │   ├── matching.py           # Propose des liens entre ingrédients et produits
│   │   │   ├── export.py             # Crée les identifiants et les rapports
│   │   │   ├── apify_command.py      # Prépare les collectes, reprises et rejeux
│   │   │   ├── apify_batch.py        # Répartit les recherches et leur budget
│   │   │   └── apify_ingestion.py    # Transforme les réponses Apify en catalogue
│   │   ├── price_sources/            # Connexions aux sources de prix
│   │   │   ├── apify_loblaws.py      # Communique avec Apify pour Maxi
│   │   │   └── pcx_products.py       # Récupère les fiches produits du pilote PC Express
│   │   └── receipts/                 # Lecture et vérification des reçus
│   │       ├── ocr.py                # Lit le texte avec Vision ou Tesseract
│   │       ├── vision_ocr.swift      # Utilise Apple Vision sur Mac
│   │       ├── parser.py             # Reconstruit les articles, quantités et prix
│   │       ├── schemas.py            # Définit le format JSON des reçus
│   │       ├── validation.py         # Vérifie les sommes, taxes et totaux
│   │       ├── web_matching.py       # Relie les articles des reçus Maxi aux fiches web
│   │       └── rules/                # Règles adaptées aux formats des reçus
│   │           ├── common.py         # Règles communes aux magasins
│   │           ├── maxi.py           # Règles des reçus Maxi
│   │           ├── metro.py          # Règles des reçus Metro
│   │           └── generic.py        # Règles pour les autres formats
│   ├── cli/                          # Commandes à lancer dans le terminal
│   │   ├── build_common_catalog.py   # Assemble les catalogues des trois enseignes
│   │   ├── export_shared_contracts.py # Exporte les schémas et exemples v1
│   │   ├── import_ingredients.py     # Importe le référentiel dans PostgreSQL
│   │   ├── import_recipes.py         # Importe les recettes sans doublons
│   │   ├── import_offers.py          # Insère ou actualise les catégories et offres
│   │   ├── import_circulars.py       # Envoie les pages et enregistre la circulaire
│   │   ├── configure_recipe_images.py # Configure les limites et droits Storage
│   │   ├── ingest_catalog.py         # Collecte ou rejoue les données Apify
│   │   ├── match_maxi_receipts.py    # Prépare et actualise les liens reçus–produits Maxi
│   │   ├── probe_pcx_products.py     # Essaie la récupération des fiches PC Express
│   │   └── extract_receipt.py        # Extrait un reçu vers un fichier JSON
│   ├── config/catalog/               # Paramètres des recherches Maxi
│   │   ├── ingredients.json          # Dix premiers ingrédients et règles de sélection
│   │   ├── apify_queries.json        # Recherches du premier lot
│   │   ├── apify_food_categories.json # Rayons pour les promotions alimentaires
│   │   ├── target_store.json         # Succursale Maxi choisie
│   │   ├── batch2/                   # Deuxième lot de dix ingrédients
│   │   │   ├── ingredients.json      # Ingrédients et règles du deuxième lot
│   │   │   └── apify_queries.json    # Recherches du deuxième lot
│   │   └── batch3/                   # Troisième lot de onze ingrédients
│   │       ├── ingredients.json      # Ingrédients et règles du troisième lot
│   │       └── apify_queries.json    # Recherches du troisième lot
│   ├── config/storage/recipe_images.sql # Politiques du bucket public recipes-images
│   ├── alembic.ini                   # Configuration sans identifiants
│   ├── contracts/v1/                 # OpenAPI, JSON Schema et exemples partagés
│   ├── alembic/                      # Chaîne unique des migrations PostgreSQL
│   │   ├── env.py                    # Connexion et métadonnées applicatives
│   │   └── versions/                 # Migrations des tables applicatives
│   │       ├── 0001_create_ingredient.py # Référentiel partagé
│   │       ├── 0002_create_recipes.py # Recettes et liens quantifiés
│   │       ├── 0003_accounts_and_ownership.py # Profils, propriété et favoris
│   │       ├── 0004_recipe_metadata.py # Difficulté et étiquettes facultatives
│   │       ├── 0005_catalog_offers.py # Catégories et offres des magasins
│   │       ├── 0006_circulars.py      # Informations des circulaires
│   │       ├── 0007_product_images.py # URL et provenance des photos de produits
│   │       ├── 0008_meal_plan.py     # Repas planifiés par compte
│   │       ├── 0009_recipe_visibility.py # Visibilité privée/publique des recettes
│   │       ├── 0010_preserve_meals.py  # Conservation des repas après suppression de recette
│   │       ├── 0011_recipe_ratings.py  # Évaluations des recettes
│   │       ├── 0012_recipe_timestamps.py # Dates pour les tris des recettes
│   │       ├── 0013_rating_versions.py # Versions du contenu évalué
│   │       ├── 0014_recipe_kitchen_units.py # Tasses et cuillères
│   │       ├── 0015_permanent_public_recipes.py # Conservation des recettes publiques après suppression du compte
│   │       ├── 0016_offer_quantity_limits.py # Prix promotionnels limités aux premières unités
│   │       ├── 0017_shopping_lists.py # Listes privées
│   │       ├── 0018_shopping_comparisons.py # Comparaisons et choix de produits
│   │       ├── 0019_shopping_courses.py # Suivi des achats
│   │       ├── 0020_shopping_reuse.py # Modèles et réutilisation des listes
│   │       ├── 0021_shopping_list_pin.py # Préférence d’épinglage
│   │       ├── 0022_product_follows.py # Produits suivis par compte
│   │       ├── 0023_shopping_list_kind.py # Types Articles / Produits
│   │       ├── 0024_multiple_shopping_pins.py # Plusieurs listes épinglées
│   │       └── 0025_template_source.py    # Origine des listes favorites et état du cœur
│   ├── docs/                         # Guides techniques du backend
│   │   ├── APIFY.md                  # Utilisation du connecteur Maxi
│   │   ├── PCX_PILOT.md              # Utilisation et limites du pilote PC Express
│   │   ├── CATALOG.md                # Format et limites du catalogue
│   │   ├── RECEIPTS.md               # Installation OCR, essais et limites
│   │   ├── DATA.md                   # Organisation et utilité des données
│   │   ├── DATABASE.md               # État implémenté et modèle étendu proposé
│   │   ├── CONTRACTS.md              # Contrats publics Recettes et Promos
│   │   ├── SUPABASE.md               # Connexion PostgreSQL côté serveur
│   │   ├── AUTH.md                   # Supabase Auth, profils et droits
│   │   ├── RECIPE_IMAGES.md          # Photos, Storage, droits et limites du prototype
│   │   ├── MIGRATIONS.md             # Migrations et imports rejouables
│   │   ├── PLANNING.md               # Calendrier, routes et limites historiques
│   │   └── examples/                 # Exemples pour expliquer la conception
│   │       └── catalog.proposed.json # Exemple de catalogue avec des prix fictifs
│   ├── postman/                      # Requêtes pour essayer l’API manuellement
│   │   └── OptiMeal.postman_collection.json # Collection à importer dans Postman
│   └── tests/                        # Tests actuels et emplacements des tests futurs
│       ├── test_catalog.py           # Vérifie les formats et correspondances
│       ├── test_circulars.py         # Conversion, dates et lecture des circulaires
│       ├── test_apify_catalog.py     # Vérifie la collecte Apify et les routes API
│       ├── test_receipts.py          # Vérifie l’extraction et les montants des reçus
│       ├── conftest.py               # Emplacement réservé aux fixtures partagées
│       ├── test_auth.py              # Validation des jetons Supabase Auth
│       ├── test_database.py          # Configuration et connexion PostgreSQL
│       ├── test_common_catalog.py    # Construction et validation du catalogue commun
│       ├── test_shared_contracts.py  # Contrats HTTP communs et exports v1
│       ├── test_ingredient_import.py # Import des ingrédients et rejeu sans doublons
│       ├── test_accounts.py          # Profils, recettes privées et isolation des comptes
│       ├── test_recipe_image_storage.py # Isolation des écritures Storage entre comptes
│       ├── test_recipes.py           # Contraintes SQL des recettes
│       ├── test_recipe_import.py     # Rejeu, conflits et transactions
│       ├── test_recipe_api.py        # Lectures HTTP sur PostgreSQL local
│       ├── test_recipe_metadata.py   # Difficulté et étiquettes des recettes
│       ├── test_pcx_probe.py         # Récupération des fiches du pilote PC Express
│       ├── test_maxi_web_matching.py # Correspondances entre reçus Maxi et fiches web
│       ├── test_planning.py          # Dates et contrats du calendrier
│       ├── test_shopping_list_storage.py # Persistance et isolation des listes
│       ├── test_shopping_list_http.py # Routes privées des listes
│       ├── test_shopping_creation_pricing.py # Prix à la création des listes
│       ├── test_shopping_courses.py  # Suivi des achats
│       └── test_shopping_recalculation.py # Recalcul des prix et conservation des achats
├── mobile/                           # Application Expo
│   ├── README.md                     # Lancement et essai sur appareil
│   ├── App.tsx                       # Onglets publics et connexion à la demande
│   ├── app/                          # Écrans des comptes, recettes, promos, calendrier et listes
│   ├── context/AuthContext.tsx       # État du compte et gestion de la session
│   ├── types/                        # Types TypeScript de l’API et de la navigation
│   ├── components/                   # Composants réutilisables du mobile
│   │   ├── RecipeImage.tsx           # Affichage des URL d’images et repli local
│   │   ├── ProductImage.tsx          # Photos des produits et icône en cas d’erreur
│   │   ├── IngredientPicker.tsx      # Recherche et sélection des ingrédients communs
│   │   ├── RecipeUnitPicker.tsx      # Sélecteur compact des six unités de recette
│   │   ├── RecipeRatingPanel.tsx     # Moyennes par critère et formulaire d’évaluation
│   │   ├── AccountRequired.tsx       # Protection des écrans personnels
│   │   ├── Toast.tsx                 # Messages brefs et actions Annuler
│   │   ├── recipes.tsx               # Composants partagés du parcours Recettes
│   │   ├── promos.ts                 # Chargement des offres/circulaires et présentation
│   │   └── lists/                    # Ajout, coches, confirmations et reprise des listes
│   ├── services/                     # Auth, client FastAPI, photos et commandes de listes
│   │   ├── shoppingAddQueue.ts        # File persistée des ajouts et coches
│   │   └── recipeForm.ts             # Règles de quantités et badges des recettes
│   ├── tests/                        # Tests des services mobiles
│   │   ├── recipeImages.test.cjs     # Photos sur téléphone et navigateur avec doubles
│   │   ├── recipeForm.test.cjs       # Tests des règles du formulaire de recette
│   │   ├── recipeCreation.test.cjs   # Parcours en cinq étapes, photos et publication
│   │   ├── visitorAccess.test.cjs    # Visiteurs et confirmation de suppression
│   │   └── accountSession.test.cjs   # Nettoyage local après suppression du compte
│   ├── eslint.config.js             # Lint Expo et règles React
│   ├── metro.config.js              # Inclusion des illustrations locales de secours
│   └── package-lock.json             # Dépendances mobiles verrouillées
├── data/                             # Données et résultats pouvant être ajoutés à Git
│   ├── README.md                     # Repères pour comprendre les données
│   ├── catalog/maxi/                 # Collectes Apify, rapports et sélections
│   │   └── data_final/               # Données Maxi regroupées
│   │       ├── README.md             # Format commun et validation Maxi
│   │       ├── produits.json         # Les 31 produits sélectionnés
│   │       └── promos.json           # Les 196 offres promotionnelles
│   ├── catalog/maxi/archives/         # Ancien format Maxi complet et validation conservés
│   ├── catalog/baseCommune/          # 31 ingrédients et 93 fiches produits
│   ├── catalog/metro/                # Échantillon de 31 produits Metro
│   ├── recipes/                      # 10 recettes et guide de leur import
│   │   └── images/                   # Illustrations initiales conservées localement
│   ├── catalog/superc/
│   │   └── produits.json             # Les 31 ingrédients et produits Super C fournis
│   ├── circulars/                    # PDF locaux des circulaires, ignorés par Git
│   ├── receipts/                     # Images, extractions et diagnostics des reçus
│   │   ├── images/                   # Photos originales
│   │   ├── extractions/              # Articles et montants extraits en JSON
│   │   ├── ocr/                      # Texte brut sauvegardé pour le rejeu
│   │   ├── archives/                 # Anciens essais de lecture
│   │   └── receipt.schema.json       # Description du format JSON des reçus
│   └── archives/                     # Essais des pistes abandonnées
│       ├── README.md                 # Explique les anciens essais
│       ├── circulaires/              # PDF sources conservés
│       └── epiceries/                # Anciennes études et collectes épiceries.ca
└── docs/                             # Pages du site de suivi du cours
    ├── index.md                      # Objectifs, présentation et échéancier
    ├── suivi.md                      # Avancement semaine par semaine
    ├── synthese.md                   # Bilan final à compléter
    ├── references.md                 # Sources et utilisation de l’IA
    └── css/no-sidebar.css            # Ajuste l’apparence du site
```

Les fichiers `__init__.py` identifient les dossiers Python comme des packages ; ils ne sont pas répétés dans l’arbre. Les captures et anciennes sorties de `data/` sont détaillées dans le [guide des données](backend/docs/DATA.md). Les dossiers générés comme `site/`, `.venv/`, `.cache/` et `__pycache__/` sont ignorés par Git et ne figurent pas ici. Le socle mobile est dans `mobile/` ; voir son [guide de lancement](mobile/README.md).

Le dossier `tools/` contient les notes locales d’architecture, décisions,
tâches et consignes. Il est actuellement ignoré par Git : les guides partagés
avec une nouvelle copie du dépôt sont les README, `backend/docs/` et `docs/`.

## Documentation

- [Validation de la notation et migrations Supabase](backend/docs/RATINGS_VALIDATION.md)
- [Comprendre le fonctionnement de l’application et du dépôt](README-fonctionnement.md)
- [Fonctionnement détaillé de l’onglet Liste : parcours, calculs et interface](backend/docs/SHOPPING_GUIDE.md)
- [Refonte Liste : audit, lots, contrats, tests et critères d’acceptation](backend/docs/SHOPPING_REFACTOR.md)
- [Structure et utilisation des données locales](backend/docs/DATA.md)
- [Catalogue pilote : utilisation et résultats](backend/docs/CATALOG.md)
- [Évaluer API Anything pour les prix et promotions](backend/docs/API_ANYTHING.md)
- [Extraction locale des reçus](backend/docs/RECEIPTS.md)
- [État et modèle de données](backend/docs/DATABASE.md)
- [Contrats communs Recettes et Promos](backend/docs/CONTRACTS.md)
- [Connexion Supabase](backend/docs/SUPABASE.md)
- [Authentification et droits](backend/docs/AUTH.md)
- [Photos des recettes et Supabase Storage](backend/docs/RECIPE_IMAGES.md)
- [Démarrer le mobile](mobile/README.md)
- [Migrations et imports](backend/docs/MIGRATIONS.md)
- [Calendrier des repas et limites actuelles](backend/docs/PLANNING.md)
- [Retrait de l’ancien moteur local des listes](backend/docs/SHOPPING_CLEANUP.md)
- [Accès unifiés Accueil, Calendrier et Liste](backend/docs/SHOPPING_ACCESS.md)
- [Onglet Liste : présentation et accès par compte/réseau](backend/docs/SHOPPING_OVERVIEW.md)
- [Création et enregistrement des listes](backend/docs/SHOPPING_CREATION.md)
- [Listes d’épicerie : conception et étapes d’implémentation](backend/docs/SHOPPING_LISTS.md)
- [Formats de vente et bases tarifaires vérifiables](backend/docs/SALE_NORMALIZATION.md)
- [Moteur de calcul des achats : paquets, poids et promotions](backend/docs/PURCHASE_CALCULATION.md)
- [Recalcul des prix et conservation des achats](backend/docs/SHOPPING_COMPARISONS.md)

Le [site de suivi du projet](https://enzot454.github.io/OptiMeal/) regroupe nos objectifs, notre avancement et les références utilisées. Il reprend le [template du cours IFT3150](https://github.com/udem-diro/template-projet).

Pour le consulter en local, ouvrir un autre terminal à la racine du projet et activer l’environnement virtuel avec la commande correspondant à votre système dans la section Installation. Les commandes suivantes sont identiques sur macOS, Linux et Windows (PowerShell).

```text
python -m zensical serve
```

Le site est accessible sur `http://localhost:8000`. Pour vérifier sa construction :

```text
python -m zensical build --clean
```

La publication sur GitHub Pages se fait automatiquement lors des mises à jour de `main`.

## Équipe

- Hamza Aqel
- Nouh Harfouche

**Superviseur :** Louis Edouard Lafontant<br>
**Session :** Automne 2026<br>
**Cours :** IFT3150 — Projet informatique, Université de Montréal

*Dernière mise à jour : 4 décembre 2026*
