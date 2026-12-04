# Évaluer Vynn sur les produits Maxi

Le test du 3 décembre 2026 recherche les **31 références Maxi présentes dans
PostgreSQL**, en conservant les identifiants communs d'ingrédients. Il produit
un catalogue séparé ; il ne modifie ni la base ni les sources Maxi actuelles.

## Lancer le test

Configurer `VYNN_API_KEY` dans `backend/.env`, puis lancer depuis la racine avec
l'environnement Python activé :

```bash
python -m backend.cli.ingest_vynn --max-calls 100
```

Au premier lancement, la commande lit les produits Maxi en transaction PostgreSQL
explicitement en lecture seule. Elle exige 31 produits pour 31 ingrédients et
sauvegarde cette sélection dans `targets.json`. Les lancements suivants reprennent
ce même instantané pour conserver le périmètre du test.

La clé reste côté serveur et n'apparaît ni dans les arguments ni dans les exports.
Les variables de l'environnement prévalent sur `backend/.env`.

Le dossier par défaut est `data/catalog/vynn/test-maxi/`, ignoré par Git.
`--output CHEMIN` permet un autre dossier ; ses réponses authentifiées doivent
rester privées. Un dossier correspond à une évaluation et à son compteur cumulé.
Ne pas changer de dossier pour contourner le plafond de 100 appels autorisés.

## Recherches et identifiants

La [documentation REST](https://vynn.ai/developers/docs) propose une résolution
directe par UPC/GTIN. Les identifiants présents en base sont des SKU Maxi
(`21004355001_EA`, par exemple), pas des codes-barres. La documentation ne décrit
pas de résolution directe des prix courants par SKU. Le test d'une recherche
textuelle de ce SKU a retourné zéro résultat.

Le script recherche donc la désignation commerciale, puis accepte uniquement
les résultats ayant **le même SKU**, l'enseigne `maxi`, la province `QC`, un
magasin identifié et une devise CAD. Il peut raccourcir le début ou la fin du
nom pour retrouver un produit. Il ne remplace jamais un SKU manquant par un
équivalent, même si son nom ressemble au produit demandé. Les résultats d'autres
enseignes restent uniquement dans les réponses brutes. Chaque recherche demande
100 résultats ; aucune pagination non documentée n'est ajoutée.

La [page MCP](https://vynn.ai/developers/mcp) décrit les mêmes usages de recherche,
codes-barres, magasins et historique. Ce script utilise REST et n'installe aucun
serveur MCP. La route d'historique ne sert pas de contournement pour lire les prix
courants.

## Quota et reprise

Chaque tentative est écrite dans `requests.jsonl` **avant** son envoi, y compris
les échecs réseau. Le plafond est compris entre 1 et 100 et s'applique au compteur
cumulé du dossier, pas seulement au processus courant. Les appels sont séquentiels,
sans reprise automatique. Une erreur HTTP arrête le traitement avec un rapport
partiel. Le compteur local ne remplace pas le quota du compte Vynn, partagé avec
les autres clients.

Relancer la même commande réutilise les réponses HTTP 200 déjà enregistrées et
cherche les correspondances dans toutes ces réponses. Une requête échouée peut
être retentée explicitement lors d'une relance, toujours dans le plafond cumulé.
Un verrou `.running` empêche deux commandes simultanées dans le même dossier.
Après un arrêt forcé, retirer ce verrou uniquement après avoir vérifié qu'aucun
processus du test n'est encore actif.

Pour reconstruire les exports sans réseau, sans base et sans clé :

```bash
python -m backend.cli.ingest_vynn --replay
```

## Fichiers produits et limites

- `targets.json` : sélection des 31 références lues en base.
- `requests.jsonl` : registre durable des tentatives sans en-tête d'authentification.
- `response-NNN.json` : réponses brutes avec paramètres, statut et heure d'appel.
- `report.json` et `report.md` : couverture, prix courants et limites.
- `catalog.json` : export validé par `CommonCatalog`, compatible avec l'import
  existant, sans import automatique.

Le magasin Vynn du test est `maxi-4540` ; les produits initiaux provenaient de
`8661`. Le nouvel export conserve ce magasin distinct. Le SKU identique ne prouve
pas que le prix s'applique à la succursale initiale.

Les prix et formats manquants restent inconnus. Le format vient uniquement de
`size` si sa quantité et son unité simples sont interprétables ; aucun ancien
format n'est repris. Les prix au poids ou les prix par unité de comparaison ne
sont pas transformés en format d'emballage. Les champs bruts restent disponibles.

Le prix courant est conservé dans le rapport. Dans l'export, `price` reçoit le
prix régulier explicite, ou le prix courant lorsque Vynn déclare le produit hors
promotion. En promotion, le prix courant devient `promo_price` ; un prix régulier
absent reste nul. Les dates de capture renseignent `retrieved_at`, jamais les dates
de validité. Aucune limite promotionnelle n'est inventée. Sans période de validité,
l'application ne peut pas confirmer qu'une promotion est active.

## Résultat du 3 décembre 2026

- **31 SKU sur 31 retrouvés exactement**, dans la succursale Maxi de référence
  au Québec, avec un prix courant pour chacun.
- **35 appels HTTP réussis**, soit **36 tentatives locales comptées** avec un
  échec réseau initial avant d'atteindre Vynn. Aucun appel MCP.
- Trois formats inconnus : banane, courgette et poitrine de poulet.
- Observations comprises entre le 24 novembre et le 3 décembre 2026. Une réponse
  obtenue aujourd'hui ne signifie pas que chaque prix a été relevé aujourd'hui.
- Aucune écriture PostgreSQL, aucune modification du catalogue actuellement servi.

Ce résultat vérifie la couverture des références retournées, pas l'exactitude
des prix en caisse, des promotions ni la disponibilité physique des produits.

Tests locaux sans réseau :

```bash
python -m pytest backend/tests/test_vynn.py -q
```
