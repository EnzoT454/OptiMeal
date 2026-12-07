---
title: Synthèse
---

<style>
    @media screen and (min-width: 76em) {
        .md-sidebar--primary {
            display: none !important;
        }
    }
</style>

# Synthèse

Nous avons développé OptiMeal pour relier le choix des repas à la préparation des courses. Le parcours principal est intégré : choisir des recettes et des portions, planifier les repas, regrouper les ingrédients, comparer les prix disponibles et suivre les achats.

## Réalisations

- **Recettes** : création manuelle guidée, photos, recherche, favoris, partage public et évaluations selon le goût, la fiabilité et la facilité.
- **Planification** : calendrier hebdomadaire, ajout de plusieurs plats, ajustement des portions et gestion des restes. L’aperçu d’épicerie porte sur une période au choix.
- **Listes d’épicerie** : regroupement des ingrédients et comparaison de quatre scénarios : Maxi, Metro, Super C et Le moins cher, qui peut combiner plusieurs magasins. Chaque liste créée reste indépendante des modifications du calendrier.
- **Courses** : listes d’items ou de produits précis, suivi des achats, actualisation des prix et sauvegardes réutilisables. 
- **Promotions et accueil** : consultation des offres et circulaires, produits suivis, idées de repas associées aux promotions et accès aux repas du jour et aux listes épinglées.
- **Données et infrastructure** : application React Native avec Expo, serveur FastAPI et services Supabase pour les comptes, PostgreSQL et les images. Le catalogue commun rassemble 31 ingrédients et 93 fiches produits des trois enseignes.

## Choix et ajustements

- La collecte des prix a demandé plusieurs essais. Nous avons retenu Apify pour Maxi et des échantillons JSON pour Metro et Super C. Leur regroupement autour d’ingrédients communs permet de relier les recettes aux produits des magasins.
- Les calculs tiennent compte des portions, des unités compatibles, des emballages entiers et des conditions promotionnelles. Un prix ou un format manquant reste signalé ; le besoin correspondant est conservé dans la liste.
- Le 17 novembre, nous avons réduit le périmètre pour privilégier la stabilisation et les tests utilisateurs. Les modes IA, le budget avancé et la contribution par reçu ont été retirés. Les outils de lecture locale des reçus sont conservés.
- Les premiers essais utilisateurs ont conduit à simplifier l’ajout des repas, l’accès à l’aperçu d’épicerie et les actions sur les listes, ainsi qu’à mieux distinguer les montants incomplets.

## Vérifications et résultats

- Les tests automatisés couvrent notamment les calculs de quantités et de prix, les droits d’accès, la conservation des achats et les reprises de commandes sans doublon. Les contrôles TypeScript, les contrats partagés et la construction du site complètent ces vérifications.
- Des parcours ont été essayés sur téléphone et dans le navigateur. Les confirmations obtenues portent sur des versions précises ; le relevé détaillé des derniers parcours sur iOS et Android compléter.
- Le parcours de préparation des courses est disponible, mais nous n’avons pas encore de mesure permettant de conclure à une économie moyenne ou à un gain de temps. Ces résultats doivent être évalués sur des scénarios comparables et à partir des retours utilisateurs.

## Apprentissages et bilan

- **Confronter nos choix aux utilisateurs** : une solution qui nous semble claire ou adaptée peut être mal comprise ou présenter des failles pendant les essais. Les retours nous ont appris à remettre en question nos choix et à simplifier certains parcours.
- **Adapter le périmètre pour avancer** : les contraintes deviennent plus précises au fil du développement. Réduire ou reporter certaines fonctionnalités nous a permis de sortir de blocages et de concentrer nos efforts sur un parcours complet et utilisable.
- **Prévoir le travail sur les données** : trouver des produits avec des prix fiables, comparables et à jour a été une difficulté importante. La qualité de la comparaison dépend autant des données disponibles que des calculs de l’application.
- **Vérifier les deux plateformes** : React Native permet de partager une grande partie du code, mais l’affichage peut différer entre iOS et Android. Nous avons dû ajuster l’interface à partir des vérifications sur les deux systèmes ; un résultat correct sur l’un ne suffit pas à valider l’autre.

## Limites et suites

- Le catalogue reste un échantillon. La fraîcheur des prix dépend des collectes et des mises à jour ; les montants affichés ne garantissent pas le prix en caisse.
- Le scénario Le moins cher compare les produits disponibles sans intégrer le coût ou le temps des déplacements. 
- Les listes nécessitent un compte et un serveur accessible. La collecte automatisée Metro et Super C, les préférences détaillées et les recommandations économiques restent à compléter.
- La priorité est de poursuivre les tests utilisateurs, corriger les blocages et consigner les résultats par plateforme avant de finaliser le bilan d’évaluation.

Le [suivi du projet](suivi.md) présente les étapes du développement.

*Dernière mise à jour : 7 décembre 2026*
