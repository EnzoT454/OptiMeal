# Migrations et tables applicatives

Alembic est l’unique chaîne de migrations des tables applicatives. Supabase
héberge PostgreSQL ; ne pas créer ces mêmes tables depuis son éditeur SQL
ou une seconde chaîne de migrations Supabase. Les révisions sont versionnées
dans `backend/alembic/versions/` et leur application dans `public.alembic_version`.

## État des listes favorites — 0025

La tête du dépôt est **0025_template_source**. Elle ajoute `source_list_id`,
nullable, dans `shopping_list_template`, avec un index par compte et une clé
étrangère `ON DELETE SET NULL`. Supprimer les courses conserve ainsi la favorite.
Les sauvegardes existantes restent intactes, sans provenance inventée.
Appliquer cette migration avant le backend qui expose l'état du cœur :

```bash
python -m alembic -c backend/alembic.ini upgrade head
```

La protection contre les doublons compare les besoins génériques et leurs
quantités sous le verrou transactionnel du compte. Elle ne repose pas sur la
révision globale de la liste : les achats et les prix ne changent pas ces besoins.
La migration a été appliquée sur Supabase le 1er décembre 2026, de 0024 à 0025.
Révision confirmée après commit et schéma conforme à `alembic check` ; empreintes
et comptages des 27 tables applicatives, nombre de comptes Auth et RLS inchangés.
La procédure avait été répétée sur PostgreSQL local jetable. Aucun doublon
existant n'a été supprimé.

## Épinglage de plusieurs listes — 0024

La migration **0024_multiple_shopping_pins** remplace la clé primaire
`owner_id` de `shopping_list_pin` par `(owner_id, list_id)`, sans supprimer les
préférences existantes. Les clés étrangères composées, cascades et RLS restent
actives. Le retour à 0023 refuse de perdre des épingles lorsqu’un compte en a
plusieurs. Appliquer cette migration avant le nouveau backend :

```bash
python -m alembic -c backend/alembic.ini upgrade head
```

La migration 0024 a été appliquée à la base Supabase configurée le 28 novembre 2026. Une nouvelle connexion après commit confirme la révision et la clé primaire composée. `alembic check` ne détecte aucune différence ; RLS reste active. Les empreintes et comptages des 27 tables applicatives ainsi que le nombre de comptes Auth sont inchangés. Aucune épingle n’était enregistrée avant la migration.

## Séparation des listes Articles / Produits — 0023

`0023_shopping_list_kind` suit `0022_product_follows`. Elle ajoute une colonne
`kind` nullable (`articles`, `products` ou NULL) et une contrainte sur les tables
`shopping_list` et `shopping_list_template`. Aucun backfill : les anciennes listes,
achats et commandes restent intacts. Les nouvelles listes mobiles ont un type
immuable, vérifié atomiquement par le service avant commit.

Appliquer avant de démarrer le nouveau backend :

```bash
python -m alembic -c backend/alembic.ini upgrade head
```

La migration a été testée sur PostgreSQL local jetable. Le 20 novembre 2026,
la base configurée dans le backend a été contrôlée : `alembic current` renvoie
`0023_shopping_list_kind (head)` et `alembic check` ne détecte aucune opération
supplémentaire. Les migrations 0022 et 0023 sont donc déjà appliquées ; aucune
migration n’a été exécutée lors de ce contrôle. Le downgrade retire les deux colonnes de
type et perd donc cette distinction pour les listes nouvelles ; il ne doit pas
être exécuté sur une base utilisée sans plan de retour arrière.

## Installer le schéma et charger le référentiel

La tête du dépôt et de la base Supabase configurée est **0025_template_source**, appliquée et vérifiée le 1er décembre 2026. Le contrôle du 28 novembre portait sur 0024 et celui du 20 novembre sur **0023_shopping_list_kind**. La migration **0021_shopping_list_pin** ajoute une liste épinglée
privée par compte, une référence composée empêchant l’épinglage d’une liste
étrangère, RLS et cascades. Après validation sur PostgreSQL local jetable, **0021 a été appliquée et vérifiée
sur Supabase le 16 novembre 2026, depuis 0020 déjà présente**. Révision confirmée
sur une nouvelle connexion après commit, schéma conforme et RLS vérifiée.
Les empreintes et comptages des 25 tables préexistantes ainsi que le nombre
de comptes Auth sont inchangés. Voir
[les accès Accueil et Calendrier](SHOPPING_ACCESS.md).

La migration **0020_shopping_reuse** ajoute les modèles privés, exclusions,
commandes idempotentes et origine des copies. Sa présence sur Supabase a été
constatée avant l’application de 0021. Voir [le guide de réutilisation](SHOPPING_REUSE.md).

La migration précédente est **0019_shopping_courses**, qui ajoute les achats produits
privés avec instantanés et couvertures. Après tests locaux, elle a été
**appliquée et vérifiée sur Supabase le 16 novembre 2026**, depuis 0018.
Révision confirmée après commit sur une nouvelle connexion ; schéma conforme
aux modèles, RLS active sans politique mobile, deux clés étrangères et index
vérifiés. Les empreintes et comptages des 21 tables applicatives préexistantes
et le nombre de comptes Auth sont conservés ; la nouvelle table est vide.
Voir [le guide des courses](SHOPPING_COURSES.md).

La migration précédente est **0018_shopping_comparisons**. Elle ajoute les
simulations privées, les choix manuels et les répartitions enregistrées ; RLS
reste activée et les simulations sont immuables. Migration vérifiée sur PostgreSQL
local, puis **appliquée sur Supabase le 16 novembre 2026**, depuis 0017 dans
une transaction. Révision confirmée après commit sur une nouvelle connexion,
schéma conforme aux modèles (`alembic check`), RLS active sans politique mobile
sur les trois nouvelles tables et déclencheur d'immutabilité des simulations
actif. Les empreintes et comptages des 18 tables applicatives préexistantes et
le nombre de comptes Auth sont conservés. Aucun prix ni donnée utilisateur
n'a été modifié. Le retour à 0017 refuse
d’effacer des choix ou répartitions existants. Voir le
[guide des comparaisons](SHOPPING_COMPARISONS.md).

`0017_shopping_lists` crée les huit tables privées
du premier lot des listes : listes, articles, quantités, contributions, achats
manuels, quantités achetées, révisions et commandes idempotentes. Les modèles
sont enregistrés dans les métadonnées Alembic. RLS est activée sans accès mobile
direct ; l’historique est protégé contre les mises à jour. Le retour à `0016`
est refusé si une liste existe. Voir le
[suivi de l’étape 3](SHOPPING_LISTS.md#25-persistance-et-services-privés--étape-3).

`0017` a été appliquée sur Supabase le **14 novembre 2026**, après la livraison
du lot A et à la demande de Hamza. Application transactionnelle depuis `0016`,
révision contrôlée sur une nouvelle connexion après commit, schéma conforme aux
modèles (`alembic check`), RLS active sans politique mobile sur les huit tables
et deux déclencheurs d’immutabilité actifs. Les empreintes et comptages des dix
tables applicatives préexistantes sont identiques avant/après, et le nombre de
comptes Auth est conservé. Aucun import de données ou changement de prix.
Les routes privées et le parcours mobile du lot A sont raccordés.

Comptages conservés lors de cette application : 8 catégories, 3 circulaires,
4 favoris, 31 ingrédients, 30 repas, 93 offres, 2 profils, 12 recettes,
63 ingrédients de recettes et 5 évaluations. Les essais PostgreSQL locaux
couvrent également contraintes, cascades, reprises et concurrence.

`0016_offer_quantity_limits` ajoute deux colonnes
facultatives à `product_offer` : `quantity_limit` et `price_after_limit`, avec
une contrainte de cohérence. Les lignes existantes restent valides avec des
valeurs nulles. Appliquer cette migration avant de redémarrer le backend
mis à jour ou d’importer les offres avec limite. Voir les
[contrats de prix conditionnels](CONTRACTS.md#prix-promotionnel-avec-limite-de-quantité).
La procédure d’import reste inchangée. Un retour à `0015` supprime uniquement
ces deux colonnes et perd les conditions enregistrées.

`0016` a été appliquée sur Supabase le 14 novembre 2026, après essais sur
PostgreSQL local. La conformité du schéma, les comptages des tables et les
quatre promotions Maxi corrigées ont été vérifiés. Les 62 autres offres
ont été conservées.

`0015_permanent_public_recipes` ajoute l’état interne
`profile.deletion_pending` pour bloquer les mutations de recettes pendant la
suppression du compte, et permet les recettes publiques sans propriétaire ni
clé de recette initiale. Un déclencheur avant suppression du profil détache
ses recettes publiques ; les recettes privées restent supprimées par cascade.
Le retour à `0014` est refusé si des recettes publiques sans auteur existent.
Elle a été appliquée sur Supabase le 5 novembre 2026 dans une transaction ;
la révision après commit, la conformité du schéma et les comptages ont été vérifiés.

`0014_recipe_kitchen_units` autorise `cup`, `tbsp`
et `tsp` dans les ingrédients des recettes, en plus de `g`, `ml` et `unit`.
Les quantités décimales sont acceptées pour ces trois nouvelles unités.
Cette migration ne modifie aucune quantité existante et refuse le retour
à `0013` si des recettes utilisent les nouvelles unités. Elle a été appliquée
sur Supabase le 5 novembre 2026 ; la révision `0014_recipe_kitchen_units` et
la contrainte autorisant les six unités ont été vérifiées après application.
`0013_rating_versions` versionne les évaluations.
`0012_recipe_timestamps` ajoute les dates pour les tris.
`0011_recipe_ratings` ajoute la table des évaluations
(voir les sections ci-dessous). La révision
`0009_recipe_visibility` ajoute à `recipe` les
champs `visibility` (privée par défaut) et `published_at` (avec fuseau), les
contraintes de publication et un index sur la visibilité. Les recettes
initiales existantes deviennent publiques ; les recettes personnelles
existantes restent privées, sans publication automatique. Aucune recette,
aucun favori ni repas n’est supprimé par cette migration. Le rejeu de l’import
initial reste compatible. Le retour à `0008` retire uniquement ces champs
et leurs contraintes/index ; il perd les choix de publication.

Les migrations `0011` à `0013` ont été appliquées sur Supabase le 2 novembre
2026 dans une transaction unique. La tête `0013` est confirmée après commit,
le schéma correspond aux modèles et les données préexistantes sont conservées.
Voir le [bilan de validation](RATINGS_VALIDATION.md).

Les contrôles de liste, détail, favoris et calendrier exigent `0009` :
appliquer les migrations avant de redémarrer le backend mis à jour. Les tests
locaux ne prouvent pas son application sur Supabase. Le 1er novembre 2026,
`0009` a également été appliquée sur le projet Supabase configuré : révision
contrôlée, schéma conforme aux modèles et comptages identiques avant/après
pour les neuf tables applicatives. Les 10 recettes initiales sont publiques ;
aucune recette personnelle n’était présente lors de cette application.

Depuis la racine, avec l’environnement Python activé et `DATABASE_URL`
configurée dans `backend/.env` ou dans l’environnement serveur :

```bash
python -m alembic -c backend/alembic.ini upgrade head
python -m backend.cli.import_ingredients
python -m backend.cli.import_ingredients
python -m backend.cli.import_recipes
python -m backend.cli.import_recipes
python -m alembic -c backend/alembic.ini current
python -m alembic -c backend/alembic.ini check
```

La première révision, `0001_ingredients`, crée uniquement `public.ingredient` :

| Colonne | Type et règle |
| --- | --- |
| `id` | `TEXT PRIMARY KEY`, clé canonique `ing_…` conservée |
| `name` | `TEXT NOT NULL`, non vide |
| `category` | `TEXT NOT NULL`, non vide |
| `aliases` | `TEXT[] NOT NULL`, tableau vide par défaut |

Sur une base neuve, le premier import traite et insère 31 ingrédients. Le
second traite les mêmes 31 lignes, en modifie 0 et conserve 31 lignes en base.
La clé primaire empêche les doublons. Un champ modifié dans le fichier source
actualise la ligne portant la même clé ; une ligne absente du fichier n’est
jamais supprimée. Le fichier est donc la référence pour ces quatre champs.
Un échec annule toute la transaction d’import.

La commande valide `data/catalog/baseCommune/ingredients.json` avant toute
connexion. `--input CHEMIN` ou `COMMON_CATALOG_PATH` permet un autre catalogue
de même format. Les 93 fiches produits, leurs prix, leurs références de source
et les 10 recettes ne sont pas importés par la commande d’ingrédients.
Les ingrédients HTTP restent sur JSON. Les recettes lisent PostgreSQL ; les
offres utilisent JSON par défaut ou PostgreSQL avec `OFFERS_SOURCE=database`.
Le démarrage FastAPI ne migre ni n’importe rien.

La migration active RLS sur `ingredient`, sans politique d’accès direct aux
clients Supabase. L’import et les futurs services utilisent la connexion
PostgreSQL serveur configurée, avec un rôle autorisé à accéder à la table.
Les identifiants restent dans `backend/.env`, jamais dans `alembic.ini`.

## Évaluations des recettes

`0011_recipe_ratings`, après `0010_preserve_meals`, crée `public.recipe_rating`
sans modifier les recettes, favoris ou repas existants :

| Colonne | Type et règle |
| --- | --- |
| `recipe_id` | TEXT, référence à `recipe.id`, suppression en cascade |
| `user_id` | UUID, référence à `profile.id`, suppression en cascade |
| `taste_score` | INTEGER obligatoire, de 1 à 5 |
| `reliability_score` | INTEGER obligatoire, de 1 à 5 |
| `ease_score` | INTEGER obligatoire, de 1 à 5 |
| `created_at`, `updated_at` | Horodatages avec fuseau, initialisés côté serveur |

La clé primaire composée initiale `(recipe_id, user_id)` interdit plusieurs
évaluations du même compte pour une recette ; `0013` y ajoute la version
(voir ci-dessous). Son index couvre les recherches par recette ;
un index supplémentaire sur `user_id` couvre celles par évaluateur. Les notes
brutes sont conservées ; aucune moyenne ni pondération n’est stockée.

RLS est activée sans politique d’accès direct pour les clients Supabase.
Les services FastAPI contrôlent désormais la visibilité et l’autoévaluation.
Les mises à jour SQLAlchemy ordinaires actualisent `updated_at` ; l’upsert de
notation renseigne aussi explicitement cet horodatage dans sa clause de mise
à jour, car ce comportement n’est pas un déclencheur SQL.

Le retour à `0010` supprime la table seulement si elle est vide ; il échoue
si des évaluations existent afin de ne pas perdre les contributions.
Cette migration est appliquée sur Supabase depuis le 2 novembre 2026.
Les routes de notation et les lectures de recettes
exigent cette table ; le formulaire mobile est intégré et son fonctionnement
sur téléphone a été confirmé globalement les 2 et 5 novembre, sans plateforme
précisée. Voir
[RATINGS.md](RATINGS.md).

## Dates et tris des recettes

`0012_recipe_timestamps` ajoute `recipe.created_at` et `recipe.updated_at`,
deux horodatages avec fuseau, et un index sur `updated_at`. Les colonnes
sont ajoutées sans défaut, puis un défaut `now()` est défini pour les futures
insertions : les dates des recettes déjà présentes restent inconnues (`NULL`).
La migration conserve leurs contenus, évaluations, favoris et repas.

Une nouvelle recette reçoit ses dates de création en base et de modification
du serveur. Une modification de contenu ou de visibilité actualise `updated_at`
via SQLAlchemy, sans changer `created_at`. Un vote ou un favori ne modifie pas
ces dates. Un import identique conserve les dates existantes et les ignore
dans la comparaison avec le fichier source ; il ne rafraîchit pas leur récence.
Les commandes SQL externes doivent renseigner explicitement la modification,
car aucun déclencheur SQL n’est ajouté.

Ces dates sont des métadonnées de lecture, refusées dans les corps de création
et d’édition. Le tri public récent utilise la publication, ou la création en
base si la publication manque. Depuis le 5 novembre 2026, Mes recettes utilise
par défaut la création décroissante (`sort=newest`), sans sélecteur dans le
mobile. Le tri explicite `sort=updated` reste disponible dans l’API pour ses
autres consommateurs.
Les dates inconnues restent à la fin, avec départage stable par identifiant.

Le tri `sort=budget`, ajouté le 20 novembre, calcule un coût temporaire depuis
les tables existantes `recipe_ingredient` et `product_offer`. Il n’ajoute aucune
colonne ni migration ; cette livraison conservait alors la tête `0023_shopping_list_kind`. La création ou
la modification d’une recette n’enregistre pas de coût. Voir
[Petit budget](CONTRACTS.md#petit-budget) pour le calcul et l’actualisation.

Appliquer `upgrade head` avant de redémarrer cette version : les lectures
utilisent les nouvelles colonnes. La migration est appliquée à Supabase depuis
le 2 novembre 2026. Le retour à `0011` supprime les deux dates et
leur index, sans supprimer les recettes ni les évaluations ; les dates connues
seraient perdues et ne seraient pas retrouvées lors d’une nouvelle montée.

## Versions des évaluations

`0013_rating_versions` ajoute `recipe.content_version` et
`recipe_rating.recipe_version`, entiers positifs initialisés à 1 pour les
lignes existantes et futures. Les valeurs des notes, recettes et horodatages
sont conservées. Cette version 1 est le point de départ du mécanisme ; elle
ne reconstitue pas d’éventuelles modifications précédant la migration.

La clé primaire de `recipe_rating` devient
`(recipe_id, user_id, recipe_version)`. Chaque compte peut réévaluer le nouveau
contenu sans écraser son ancien vote ; les moyennes et le tri utilisent
uniquement les notes dont la version égale celle de la recette courante.
Les clés étrangères et suppressions en cascade restent en place, ainsi que
RLS sans politique client. Supprimer sa contribution retire toutes ses
versions pour la recette.

Les services incrémentent le compteur pour les changements d’ingrédients,
d’étapes, de portions ou de durées. Ils vérifient la version demandée par un
vote sous le verrou de recette ; un décalage renvoie 409. Le compteur seul
n’archive pas les anciens contenus et ne remplace pas les futurs instantanés
historiques. Les commandes SQL externes doivent respecter ces règles : les
contraintes vérifient la positivité et l’unicité, pas le contenu entre tables.

Le retour à `0012` refuse de supprimer les versions si une recette ou un vote
a une version supérieure à 1, afin d’éviter de perdre la distinction entre
contenus évalués. Les lectures et écritures actuelles exigent `0013`.
La migration est appliquée sur Supabase depuis le 2 novembre 2026.

## Tables des recettes

La révision `0002_recipes`, après `0001_ingredients`, crée deux tables vides :

| Table | Contenu et contraintes |
| --- | --- |
| `recipe` | `id TEXT` au format public `recipe_…`, `seed_key` unique, nom, description, portions positives, durées non négatives et total cohérent, image nullable, étapes JSONB et `review_required` vrai par défaut |
| `recipe_ingredient` | Références textuelles à la recette et à l’ingrédient, position positive unique par recette, quantité exacte `NUMERIC`, unité `g`, `ml` ou `unit`, préparation nullable |

Une recette ne peut référencer deux fois le même ingrédient. Les quantités
sont positives et finies ; les pièces (`unit`) exigent un nombre entier.
La suppression d’une recette supprime ses liens ; un ingrédient encore
utilisé ne peut pas être supprimé. Un index sur `ingredient_id` permet
de retrouver les recettes concernées.

Les étapes sont un tableau JSONB non vide. Leur contenu et leur ordre seront
validés par `RecipeSeedDocument` à l’import ; la contrainte SQL contrôle
seulement le type tableau et sa présence. Les quantités n’ont pas d’échelle
fixe : elles conservent leurs décimales, sans conversion par un flottant.

RLS est activée sur les deux tables, sans politique d’accès direct depuis
les clients Supabase. Les comptes, recettes personnelles et favoris sont
ajoutés par la révision suivante, `0003_accounts`, décrite ci-dessous.
L’import des 10 recettes et les lectures HTTP depuis PostgreSQL sont disponibles.
Les routes `/api/v1/recipes` et `/api/v1/recipes/{id}` requièrent la connexion
serveur. Une base vide produit une liste vide ; une base inaccessible ou des
tables absentes produisent 503, sans repli sur les JSON. Les mises à jour en
base sont visibles dès la prochaine requête. Voir les [contrats](CONTRACTS.md).

Les modèles utilisent le schéma PostgreSQL par défaut `public` implicitement
pour permettre la comparaison des clés étrangères par Alembic ; les migrations
qualifient explicitement leurs tables avec `public`.

## Comptes et propriété

`0003_accounts` ajoute `profile`, `favorite` et `recipe.owner_id` lié au profil
Supabase. `seed_key` devient nullable pour les recettes personnelles ; les
recettes de départ conservent leur clé et leur propriétaire nul. La migration
ne crée pas `auth.users` et conserve les imports existants. Les droits sont
vérifiés côté FastAPI ; RLS reste activée sans accès direct au mobile.
Voir le [guide Auth](AUTH.md) pour le détail et le parcours de vérification.

## Difficulté et étiquettes

`0004_recipe_metadata` ajoute `recipe.difficulty` (`easy`, `medium`, `hard`
ou `null`) et `recipe.tags` (tableau vide par défaut, au plus 10 chaînes).
Les recettes existantes, leurs photos, leurs propriétaires et leurs liens
sont conservés. Aucune difficulté ni étiquette économique n’est inventée pour
les recettes initiales. Appliquer `upgrade head` avant de relancer l’API mise à jour.

Le retour en arrière refuse de supprimer ces colonnes si elles contiennent
des métadonnées. Une ancienne requête PUT qui omet ces nouveaux champs conserve
leurs valeurs. Le badge Rapide est calculé à partir de la durée totale, sans
étiquette stockée. Voir les [contrats](CONTRACTS.md).

## Catégories, offres et circulaires

`0005_catalog_offers` crée `category` et `product_offer`. Une offre stockée
référence un ingrédient, un rayon facultatif et un produit marchand : nom,
enseigne, succursale éventuelle, format, prix de base, prix promo, dates et
provenance. Les montants utilisent `NUMERIC` sans échelle imposée.

Après l’import des ingrédients :

```bash
python -m backend.cli.import_offers
python -m backend.cli.import_offers
```

La commande valide le catalogue commun et ses catégories avant connexion.
Elle importe actuellement 8 catégories et 93 fiches produits dans une
transaction, en conservant leurs identifiants. Un second passage identique
ne modifie aucune offre. Les lignes modifiées sont actualisées ; celles
absentes du fichier ne sont pas supprimées. Les anciennes valeurs ne sont
pas conservées : l’historique des prix reste à développer.

`0006_circulars` crée `circular`, avec une ligne par enseigne : dates de
validité, nombre de pages, préfixe Storage et date d’import. Les images sont
dans le bucket public `circulars`. La commande d’import remplace la circulaire
du magasin ; elle ne conserve pas les anciennes semaines. Voir la
[procédure d’import](../README.md#promos-et-circulaires-de-la-semaine).

RLS est activée sur ces trois tables, sans accès direct depuis le client
mobile. FastAPI les lit avec sa connexion serveur. Les retours en arrière de
`0005` et `0006` suppriment leurs tables et leurs données ; ils ne constituent
pas une procédure de conservation de l’historique.

## Photos des produits

`0007_product_images`, après `0006_circulars`, ajoute deux colonnes à
`public.product_offer` :

| Colonne | Type et règle |
| --- | --- |
| `image_url` | `TEXT NULL`, URL de la photo ; contrainte SQL imposant le préfixe `https://` lorsqu’elle est renseignée |
| `image_source` | `TEXT NULL`, provenance de la photo, par exemple `maxi`, `metro` ou `superc` |

Les lignes existantes sont conservées avec ces champs à `NULL`. La migration
ne télécharge aucune image et ne remplit pas les URL. Depuis la racine,
après configuration du serveur et import initial des ingrédients :

```bash
python -m alembic -c backend/alembic.ini upgrade head
python -m backend.cli.build_common_catalog
python -m backend.cli.import_offers
```

L’assembleur reprend `ImageUrl` et `ImageSource` des fichiers `produits.json`
des trois enseignes et les transforme en `image_url` et `image_source` dans
le catalogue commun. L’import insère ou actualise ces champs ; un rejeu
identique ne modifie aucune ligne. Un catalogue sans photo fournit `NULL` :
son import peut donc aussi retirer un lien précédemment enregistré.

Appliquer `0007` avant les lectures PostgreSQL du code actuel. En lecture
JSON, redémarrer FastAPI après reconstruction du catalogue. Les photos
restent sur les serveurs des magasins, indépendamment des buckets Storage
des recettes et circulaires. Le retour en arrière supprime les deux colonnes
et leurs valeurs, sans supprimer les produits ni leurs prix. Voir les
[contrats des photos de produits](CONTRACTS.md#photos-des-produits).

## Repas planifiés

`0008_meal_plan`, après `0007_product_images`, crée `meal_plan_entry` : UUID,
propriétaire, date, moment du repas, recette ou note, portions et marquage de
restes. À l’origine, les clés étrangères supprimaient les entrées lors de la
suppression du compte ou de la recette référencée. Depuis `0010_preserve_meals`,
la suppression d’une recette conserve le repas et met sa référence à NULL ;
la suppression du compte retire toujours ses propres entrées. RLS est activée ; le mobile passe par
FastAPI. L’historique par instantanés n’est pas encore implémenté.

Appliquer `python -m alembic -c backend/alembic.ini upgrade head` avant les
requêtes Calendrier. Le retour en arrière supprime la table et ses entrées.
L’audit local n’applique aucune migration au projet Supabase distant. Voir le
[guide du calendrier](PLANNING.md) pour les routes, contraintes et limites.

### Conservation après suppression — 0010

`0010_preserve_meals` remplace la cascade de `recipe_id` par `ON DELETE SET NULL`
et adapte les contraintes : une entrée existante sans recette ni note représente
une recette supprimée, y compris pour les restes. La validation HTTP continue
à exiger une recette accessible ou une note à la création. Aucun repas ni
contenu de recette n’est copié ; les droits de lecture sont toujours contrôlés.

La migration a été appliquée sur Supabase le 1er novembre 2026 : schéma conforme
aux modèles, référence SET NULL vérifiée et comptages des neuf tables inchangés,
dont 10 repas conservés. Elle ne reconstitue pas les repas supprimés auparavant.
Un retour à 0009 est refusé tant que des entrées sans recette ni note existent,
pour éviter leur suppression silencieuse. Le rejeu de la migration est sans effet.

## Importer les recettes et rejouer la commande

```bash
python -m backend.cli.import_recipes
```

La commande valide `data/recipes/initial_recipes.json` avant de se connecter,
puis vérifie que tous les ingrédients référencés sont en base. Elle importe
les recettes et leurs liens dans une seule transaction. Les identifiants
publics restent `recipe_` suivi de `seed_key`, et les quantités sont converties
directement des chaînes vers `Decimal`.

Sur une base sans recettes, le premier passage ajoute les 10 recettes et leurs
liens ; le second ajoute 0 recette et reconnaît les 10 comme déjà identiques.
Il n’impose pas de limite de 10 au code. Une recette absente du fichier reste
en base. Les recettes importées gardent `review_required: true`.

Un même identifiant ou `seed_key` avec un contenu différent constitue un
conflit : nom, portions, durées, étapes, statut de revue, ingrédients, ordre,
quantités ou préparation. L’import échoue et annule aussi les ajouts effectués
plus tôt dans ce passage. Il n’écrase aucune correction existante. Modifier
le JSON après son import demande donc de résoudre explicitement ce conflit ;
la commande ne propose pas d’option de remplacement forcé.

`--input CHEMIN` sélectionne un autre fichier au format `recipe-seed-1.0`.
Sans cette option, `RECIPE_SEED_PATH` prévaut sur le chemin par défaut. Les
chemins relatifs partent de la racine du dépôt. Les erreurs de connexion ne
révèlent pas les identifiants PostgreSQL.

## Ajouter une migration à deux

1. Partir de la dernière révision commune et répartir les tables : recettes
   pour un développeur, produits et offres pour l’autre. Les références aux
   ingrédients utiliseront `public.ingredient.id`, en texte.
2. Définir les modèles avec `Base` dans le domaine concerné, puis importer
   leur module dans `backend/alembic/env.py` pour enregistrer les métadonnées.
3. Générer et relire la migration :

   ```bash
   python -m alembic -c backend/alembic.ini revision --autogenerate -m "create recipes"
   python -m alembic -c backend/alembic.ini upgrade head
   python -m alembic -c backend/alembic.ini check
   ```

4. Versionner ensemble modèle, migration et tests. Ne pas modifier une
   révision déjà appliquée : ajouter une nouvelle révision de correction.
   Coordonner l’ordre des migrations lors de l’intégration des branches et
   conserver une seule tête (`python -m alembic -c backend/alembic.ini heads`).

L’autogénération inspecte seulement les tables de `public` enregistrées dans
nos modèles. Elle ignore les tables internes de Supabase et les autres tables
non gérées. Pour supprimer une table applicative, écrire explicitement cette
opération dans une nouvelle migration : le filtre évite les suppressions
automatiques de tables absentes des métadonnées.

`upgrade head --sql` permet de consulter le SQL sans connexion. Un retour
à `base` supprimerait la table et ses données : les tests le vérifient
uniquement dans une base locale jetable.

## Tests

```bash
python -m pytest backend/tests -q
python -m backend.cli.export_shared_contracts --check
```

Les tests ordinaires n’accèdent pas à Supabase. Pour les tests
d’intégration, définir `OPTIMEAL_TEST_DATABASE_URL` vers un PostgreSQL local
jetable dont le nom commence par `optimeal_test_`, puis relancer pytest.
Créer cette base en UTF-8 ; un cluster initialisé sans locale peut sinon
utiliser SQL_ASCII, incompatible avec les lectures textuelles du pilote du projet.
Chaque test annule ses modifications de schéma et ses données. La CI fournit
automatiquement ce PostgreSQL temporaire. Les contrôles couvrent migration,
absence de divergence du modèle, import répété, mise à jour sans suppression,
annulation après échec et préservation des tables non gérées. Les tests des
recettes vérifient aussi les références, les doublons, les contraintes de
quantité et durée, les suppressions et la compatibilité des 10 recettes
initiales avec les tables. Leurs insertions restent dans la base de test.
Les tests de l’import vérifient également le rejeu complet, les ingrédients
manquants, les conflits après modifications et l’annulation des ajouts partiels.

Le test de conversion PDF exige PyMuPDF, déjà déclaré dans `requirements.txt`.
Une installation incomplète fait désormais échouer ce test au lieu de l’ignorer.
Pour réinstaller les dépendances dans l’environnement virtuel actif :

```bash
python -m pip install -r requirements.txt
```

Pour une vérification complète sans test ignoré, installer ces dépendances et
définir `OPTIMEAL_TEST_DATABASE_URL` vers la base locale jetable avant pytest.
Sans cette variable, les tests PostgreSQL restent volontairement ignorés :
ils ne doivent jamais utiliser automatiquement la base Supabase du projet.
L’option `-rs` affiche la raison de chaque test ignoré.

*Dernière mise à jour : 20 novembre 2026*
