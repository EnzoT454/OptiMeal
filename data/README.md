# Données locales OptiMeal

Le [guide des données](../backend/docs/DATA.md) explique la structure, chaque type de fichier et les commandes à utiliser.

Le [catalogue commun](catalog/baseCommune/README.md) réunit les 31 ingrédients
et les produits Maxi, Metro et Super C avec des identifiants partagés par les
[recettes initiales](recipes/README.md). Il se régénère avec
`python -m backend.cli.build_common_catalog` à partir des fichiers sources.

```text
data/
├── catalog/
│   ├── baseCommune/    # 31 ingrédients, 93 fiches produits et correspondance
│   ├── metro/         # Échantillon de 31 ingrédients et produits
│   ├── superc/        # Échantillon de 31 ingrédients et produits
│   └── maxi/          # Collectes Apify, reçus rapprochés et pilote PC Express
│       ├── data_final/ # 31 références et 196 promotions, format commun
│       └── archives/data_final-before-common-format/
├── recipes/           # 10 recettes de démonstration et guide d’import
├── message.txt        # Source fournie des données Super C
├── receipts/
│   ├── images/        # Photos originales
│   ├── extractions/   # Résultats structurés Vision, Tesseract et rejeux
│   ├── ocr/           # Blocs OCR bruts pour le rejeu
│   ├── archives/      # Diagnostics antérieurs
│   └── receipt.schema.json
└── archives/
    ├── circulaires/   # PDF sources de la piste abandonnée
    └── epiceries/     # Anciennes études et collectes épiceries.ca
```

## Actualisation locale du 28 novembre 2026

Les fichiers `produits.json` de Maxi, Metro et Super C ont été mis à jour pour les promotions du **26 novembre au 2 décembre 2026**, puis `baseCommune/ingredients.json` a été reconstruit. Les 31 ingrédients et 93 fiches produits sont conservés. Chaque fiche garde ses propres dates ; tous les produits n’ont pas été relevés à nouveau. Le fichier Maxi `promos.json` reste un relevé historique distinct.

Le merge ne déclenche aucun import PostgreSQL ni import de circulaire. Pour les lectures JSON, redémarrer FastAPI ; pour les offres en base et le classement Petit budget, importer explicitement les offres après vérification. L’import des PDF de circulaires reste indépendant des prix.

Pour une collecte, commencer par `report.md`. `raw.json` est la capture source ; `catalog.json` est l’export pour FastAPI. Les nouvelles collectes demandent une vérification ; les données Maxi retenues dans `data_final/` ont déjà été revues et vérifiées par Hamza.

Les deux fichiers de `catalog/maxi/data_final/` utilisent maintenant le même tableau et les mêmes attributs que Super C : `Id`, `NomProduit`, `Categorie`, `alias`, `Produits`. Ils conservent les 31 références et les 196 promotions, leurs prix et la succursale `8661`, avec `Source: apify`. Les dates et quantités inconnues restent `null`. La validation de Hamza du 4 octobre 2026 et les détails techniques sont conservés dans `catalog/maxi/archives/data_final-before-common-format/`. Le [guide du format commun](catalog/maxi/data_final/README.md) explique les correspondances.

Les données Super C sont dans `catalog/superc/produits.json`, initialement mises en forme à partir de `message.txt`, puis actualisées dans `produits.json`. Le fichier initial reste une source historique. Le tableau contient 31 ingrédients avec leur catégorie, leurs alias et leurs produits : identifiant, description, magasin `605`, prix, unité, quantité, dates, promotion et URL. Les noms de champs d’origine sont conservés. Aucune validation humaine des données Super C n’a encore été consignée ; la validation Maxi ne s’y applique pas.

Pour un reçu, consulter `source.filename` et `source.engine` dans le JSON pour retrouver l’image et le moteur. La présence d’un fichier ne signifie pas que ses prix ont été confirmés.

Ce dossier n’est pas ignoré par Git et peut être versionné. Les reçus et leur texte OCR peuvent contenir des informations privées : vérifier et masquer ces informations avant de les publier.
