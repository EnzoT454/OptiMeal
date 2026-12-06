import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { HomeStackParams } from "../types/navigation";
import { useAuth } from "../context/AuthContext";
import { RecipeScreen, recipeColors as c, recipeStyles } from "../components/recipes";
import { MEALS, MEAL_COLORS, MEAL_LABELS, dayFullName, getPlan, mealName, mondayOf, recipeUnavailable, toISODate } from "../components/planning";
import HomeListCard from '../components/lists/HomeListCard';
import { shoppingListDestination } from '../services/shoppingNavigation';
import { loadPinnedLists } from "../services/shoppingAccess";
import { storeName } from "../components/promos";
import { deal } from "../components/deal";
import { fetchAllOffers, isOnPromo } from "../components/search";
import { followsOffer } from "../components/follows";
import { useFollows } from "../components/useFollows";
import { verifierPromosSuivies } from "../components/promosNonVues";
import MenuCompte, { type SectionMenu } from "../components/MenuCompte";
import type { MealPlanEntry, MealType, Offer } from "../types/api";
import type { ShoppingListRead } from "../types/shoppingLists";

// =====================================================================
// Accueil : en-tête (avatar à droite → menu du compte) + 3 sections
//   1. Aujourd'hui / Demain → tous les repas du jour (appui = la recette)
//   2. Mes listes           → carrousel des listes épinglées (appui = la liste)
//   3. Promos suivies       → 1 carte large, 2 cartes côte à côte, ou un carrousel (3 et plus)
//   Les repas suivent la même règle que les promos : 1 → large, 2 → côte à côte, 3+ → carrousel
// =====================================================================

const HEURE_BASCULE = 24;       // 24 = on garde les repas d'aujourd'hui jusqu'à minuit
const NB_PROMOS_MAX = 8;

// Fond de l'Accueil : menthe pâle (avant : vert-gris "#eef2ea")
const FOND_ACCUEIL = "#eef6f1";

const ORANGE_FONCE = "#7a4106";
const ORANGE_PALE = "#fff1d6";
const PRIX_PROMO = c.green;   // même vert que les prix de la page Promos

function salutation(d: Date) {
  const h = d.getHours();
  if (h < 12) return "Bonjour";
  if (h < 18) return "Bon après-midi";
  return "Bonsoir";
}

const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);

function plusJours(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

// Le jour à afficher : aujourd'hui pendant la journée, demain le soir
function jourQuiCompte(maintenant: Date) {
  const demain = maintenant.getHours() >= HEURE_BASCULE;
  const date = demain ? plusJours(maintenant, 1) : maintenant;
  return { iso: toISODate(date), titre: demain ? "Demain" : "Aujourd'hui", estDemain: demain };
}

// Les copies actives restent visibles jusqu’à leur fin explicite, sans échéance.
function listesEnCours(listes: ShoppingListRead[]) {
  return listes.filter(l => l.status === 'draft' || l.status === 'active')
    .sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
}


// "≈ 21 $" si tous les prix sont connus, "au moins 21 $" sinon, rien si aucun prix connu
// Prix et rabais d'une offre (montants en texte, ex. "2.49")
function prixRegulier(o: Offer): number | null {
  const n = Number(o.price.amount);
  return Number.isFinite(n) && n > 0 ? n : null;
}
function prixPromo(o: Offer): number | null {
  const n = Number(o.promo_price?.amount);
  return Number.isFinite(n) && n > 0 ? n : null;
}
function rabais(o: Offer): number | null {
  const base = prixRegulier(o);
  const promo = prixPromo(o);
  if (base === null || promo === null || base <= promo) return null;
  return Math.round((1 - promo / base) * 100);
}
const enDollars = (n: number) => `${n.toFixed(2).replace(".", ",")} $`;

export default function HomeScreen({ navigation }: NativeStackScreenProps<HomeStackParams, 'Home'>) {
  const { session } = useAuth();
  const maintenant = new Date();
  const [menuOuvert, setMenuOuvert] = useState(false);

  const sectionsMenu: SectionMenu[] = [
    { titre: "Mon épicerie", elements: [
      { icone: "format-list-checks", titre: "Listes favorites", onPress: () => navigation.getParent()?.navigate("Liste", { screen: "Lists", params: { section: "saved" } }) },
      { icone: "bell-outline", titre: "Produits suivis", onPress: () => navigation.getParent()?.navigate("Promos", { screen: "Follows" }) },
      { icone: "cancel", titre: "Ingrédients non suggérés", onPress: () => navigation.navigate("Exclusions") },
    ]},
    { titre: "Application", elements: [
      { icone: "cog-outline", titre: "Paramètres", onPress: () => navigation.navigate("Paramètres") },
    ]},
  ];

  return (
    // Fond vert-gris très pâle : les cartes blanches ressortent (option 1)
    <RecipeScreen fond={FOND_ACCUEIL}>
      <View style={styles.header}>
        <View style={styles.greeting}>
          <Text style={styles.date}>{majuscule(dayFullName(maintenant))}</Text>
          <Text accessibilityRole="header" style={styles.salut}>{salutation(maintenant)}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mon compte"
          accessibilityHint="Ouvre le menu du compte."
          onPress={() => setMenuOuvert(true)}
          style={({ pressed }) => [styles.boutonProfil, pressed && styles.appuye]}
        >
          <MaterialCommunityIcons name="account-outline" size={21} color={c.green} accessible={false} />
        </Pressable>
      </View>

      {session ? (
        <TableauDeBord key={session.user.id} />
      ) : (
        <View style={styles.carte}>
          <Text style={styles.titreCarte}>Bienvenue dans OptiMeal</Text>
          <Text style={recipeStyles.body}>
            Découvre les recettes, les promotions et les circulaires. Connecte-toi pour planifier tes repas
            et retrouver tes listes d’épicerie ici.
          </Text>
        </View>
      )}

      <MenuCompte visible={menuOuvert} onFermer={() => setMenuOuvert(false)} sections={sectionsMenu} />
    </RecipeScreen>
  );
}

function TableauDeBord() {
  const { session } = useAuth();
  const user = session?.user.id;
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(300, Math.max(216, width - 112));
  const navigation = useNavigation<any>();
  const maintenant = new Date();
  const jour = jourQuiCompte(maintenant);

  // Repas : cette semaine + la suivante (demain peut tomber la semaine prochaine)
  const [repas, setRepas] = useState<MealPlanEntry[]>([]);
  const [chargementRepas, setChargementRepas] = useState(true);
  const [erreurRepas, setErreurRepas] = useState(false);

  // Listes d'achats (onglet Liste)
  const [listes, setListes] = useState<ShoppingListRead[]>([]);
  const [chargementListes, setChargementListes] = useState(true);
  const [erreurListes, setErreurListes] = useState(false);
  const [essai, setEssai] = useState(0);

  // Produits suivis (onglet Promos) : même logique que FollowsScreen
  const { follows, recharger: rechargerSuivis } = useFollows();
  const [offres, setOffres] = useState<Offer[]>([]);
  const [chargementPromos, setChargementPromos] = useState(true);
  const [erreurPromos, setErreurPromos] = useState(false);

  // Recharger chaque fois qu'on revient sur l'Accueil
  useFocusEffect(useCallback(() => {
    let annule = false;
    setErreurRepas(false);
    setErreurListes(false);
    setErreurPromos(false);

    const lundi = mondayOf(new Date());
    Promise.all([getPlan(toISODate(lundi)), getPlan(toISODate(plusJours(lundi, 7)))])
      .then(([cetteSemaine, semaineProchaine]) => {
        if (annule) return;
        setRepas([...cetteSemaine.entries, ...semaineProchaine.entries]);
      })
      .catch(() => { if (!annule) setErreurRepas(true); })
      .finally(() => { if (!annule) setChargementRepas(false); });

    if (user) loadPinnedLists(user)
      .then((page) => { if (!annule) setListes(page); })
      .catch(() => { if (!annule) setErreurListes(true); })
      .finally(() => { if (!annule) setChargementListes(false); });

    Promise.all([rechargerSuivis(), fetchAllOffers()])
      .then(async ([, items]) => {
        if (annule) return;
        await rechargerSuivis(items);
        if (!annule) setOffres(items);
      })
      .catch(() => { if (!annule) setErreurPromos(true); })
      .finally(() => { if (!annule) setChargementPromos(false); });

    return () => { annule = true; };
  }, [essai, rechargerSuivis, user]));

  // Point rouge à côté de « Suivis » calculé dès l'ouverture de l'app (nouvelle promo sur un produit suivi)
  useEffect(() => {
    if (offres.length) void verifierPromosSuivies(user ?? null, follows, offres);
  }, [user, follows, offres]);

  // Navigation
  const ouvrirSemaine = () => navigation.navigate("Calendrier", { vue: "repas" });
  const ouvrirRepas = (e: MealPlanEntry) => {
    if (e.recipe_id && !recipeUnavailable(e)) {
      navigation.navigate("Detail", { id: e.recipe_id }); // écran recette dans l'Accueil
    } else {
      ouvrirSemaine(); // note libre ou recette supprimée
    }
  };
  const ouvrirListes = () => navigation.navigate("Liste", { screen: "Lists" });
  const creerListe = () => navigation.navigate("Liste", {
    screen: "CreateList", params: { period: undefined, kind: undefined }, initial: false,
  });
  const ouvrirListe = (id: string) => (navigation.getParent?.() ?? navigation).navigate("Liste", shoppingListDestination(id));
  const ouvrirSuivis = () => navigation.navigate("Promos", { screen: "Follows", initial: false });
  const ouvrirPromos = () => navigation.navigate("Promos", { screen: "List" });
  const ouvrirOffre = (o: Offer) => navigation.navigate("Promos", { screen: "Detail", params: { offer: o }, initial: false });
  const reessayer = () => {
    setChargementRepas(true); setChargementListes(true); setChargementPromos(true);
    setEssai((n) => n + 1);
  };

  // Données affichées
  const repasDuJour = repas
    .filter((e) => e.date === jour.iso)
    .sort((a, b) => MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal));

  const listesAffichees = listesEnCours(listes);
  const chargement = chargementListes;

  const suivisEnPromo = offres
    .filter((o) => follows.some((f) => followsOffer(f, o)) && isOnPromo(o))
    .sort((a, b) => (rabais(b) ?? 0) - (rabais(a) ?? 0))
    .slice(0, NB_PROMOS_MAX);

  return (
    <>
      {/* ================= 1. Aujourd'hui / Demain ================= */}
      <View style={styles.section}>
        <TitreSection titre={jour.titre} lien="Ma semaine" onLien={ouvrirSemaine} />

        {chargementRepas && <View style={styles.carte}><ActivityIndicator color={c.green} /></View>}

        {!chargementRepas && erreurRepas && (
          <View style={styles.carte}>
            <Text style={recipeStyles.body}>Impossible de charger tes repas. Vérifie ta connexion.</Text>
            <Pressable accessibilityRole="button" onPress={reessayer}><Text style={styles.lien}>Réessayer</Text></Pressable>
          </View>
        )}

        {!chargementRepas && !erreurRepas && repasDuJour.length === 0 && (
          <Pressable accessibilityRole="button" onPress={ouvrirSemaine}
            style={({ pressed }) => [styles.carteLigne, pressed && styles.appuye]}>
            <View style={[styles.vignette, styles.vignetteVide]}>
              <MaterialCommunityIcons name="plus" size={24} color={c.muted} accessible={false} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.nom}>Rien de prévu</Text>
              <Text style={styles.detail}>
                {jour.estDemain ? "Planifie tes repas de demain." : "Planifie tes repas d'aujourd'hui."}
              </Text>
            </View>
            <Text style={styles.lien}>Planifier</Text>
          </Pressable>
        )}

        {/* 1 repas : une carte large */}
        {!chargementRepas && !erreurRepas && repasDuJour.length === 1 && (
          <CarteRepas repas={repasDuJour[0]} mode="large" onPress={() => ouvrirRepas(repasDuJour[0])} />
        )}

        {/* 2 repas : deux cartes côte à côte */}
        {!chargementRepas && !erreurRepas && repasDuJour.length === 2 && (
          <View style={styles.deuxColonnes}>
            {repasDuJour.map((e) => (
              <CarteRepas key={e.id} repas={e} mode="moitie" onPress={() => ouvrirRepas(e)} />
            ))}
          </View>
        )}

        {/* 3 repas ou plus : le carrousel */}
        {!chargementRepas && !erreurRepas && repasDuJour.length >= 3 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carrousel}>
            {repasDuJour.map((e) => (
              <CarteRepas key={e.id} repas={e} mode="carrousel" onPress={() => ouvrirRepas(e)} />
            ))}
          </ScrollView>
        )}
      </View>

      {/* ================= 2. Mes listes ================= */}
      <View style={styles.section}>
        <TitreSection titre="Mes listes" lien="Tout voir" onLien={ouvrirListes} />

        {chargement && <View style={styles.carte}><ActivityIndicator color={c.green} /></View>}

        {!chargement && erreurListes && (
          <View style={styles.carte}>
            <Text style={recipeStyles.body}>Impossible de charger tes listes. Vérifie ta connexion.</Text>
            <Pressable accessibilityRole="button" onPress={reessayer}><Text style={styles.lien}>Réessayer</Text></Pressable>
          </View>
        )}

        {!chargement && !erreurListes && listesAffichees.length === 0 && (
          <View style={styles.carte}>
            <View style={styles.ligneIcone}>
              <View style={styles.tuileIcone}>
                <MaterialCommunityIcons name="basket-outline" size={22} color={c.green} accessible={false} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.nom}>Aucune liste épinglée</Text>
              </View>
            </View>
            <Pressable accessibilityRole="button" onPress={creerListe}
              style={({ pressed }) => [styles.boutonVert, pressed && styles.appuye]}>
              <MaterialCommunityIcons name="plus" size={18} color="white" accessible={false} />
              <Text style={styles.texteBoutonVert}>
                Créer une liste
              </Text>
            </Pressable>
          </View>
        )}

        {!chargement && !erreurListes && listesAffichees.length > 0 && (
          <FlatList horizontal data={listesAffichees} keyExtractor={list => list.id}
            showsHorizontalScrollIndicator={false} decelerationRate="fast" snapToInterval={cardWidth + 12}
            contentContainerStyle={{ gap: 12, paddingVertical: 4 }}
            renderItem={({ item }) => <HomeListCard list={item} width={cardWidth} onPress={() => ouvrirListe(item.id)} />} />
        )}
      </View>

      {/* ================= 3. Promos suivies ================= */}
      <View style={styles.section}>
        <TitreSection titre="Promos suivies" lien={follows.length > 0 ? "Tout voir" : undefined} onLien={ouvrirSuivis} />

        {chargementPromos && <View style={styles.carte}><ActivityIndicator color={c.green} /></View>}

        {!chargementPromos && erreurPromos && (
          <View style={styles.carte}>
            <Text style={recipeStyles.body}>Impossible de charger les promos. Vérifie ta connexion.</Text>
            <Pressable accessibilityRole="button" onPress={reessayer}><Text style={styles.lien}>Réessayer</Text></Pressable>
          </View>
        )}

        {!chargementPromos && !erreurPromos && follows.length === 0 && (
          <Pressable accessibilityRole="button" onPress={ouvrirPromos}
            style={({ pressed }) => [styles.carteLigne, pressed && styles.appuye]}>
            <View style={[styles.tuileIcone, { backgroundColor: ORANGE_PALE }]}>
              <MaterialCommunityIcons name="bell-outline" size={20} color={ORANGE_FONCE} accessible={false} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.nom}>Suis tes produits préférés</Text>
              <Text style={styles.detail}>Tu verras ici quand ils sont en promo.</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color={c.muted} accessible={false} />
          </Pressable>
        )}

        {!chargementPromos && !erreurPromos && follows.length > 0 && suivisEnPromo.length === 0 && (
          // Version courte : une ligne en gras + une petite ligne (laisse la place aux repas et aux listes)
          <View style={[styles.carteLigne, styles.carteCourte]}
            accessible accessibilityLabel={`Aucune promo cette semaine sur tes ${follows.length} produits suivis`}>
            <View style={[styles.tuileIcone, styles.tuileCourte]}>
              <MaterialCommunityIcons name="bell-sleep-outline" size={18} color={c.green} accessible={false} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.nomCourt} numberOfLines={1} maxFontSizeMultiplier={1.2}>Aucune promo cette semaine</Text>
              <Text style={styles.detail} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                sur tes {follows.length} produit{follows.length > 1 ? "s" : ""} suivi{follows.length > 1 ? "s" : ""}
              </Text>
            </View>
          </View>
        )}

        {/* 1 produit : une carte pleine largeur */}
        {!chargementPromos && !erreurPromos && suivisEnPromo.length === 1 && (
          <CartePromoLarge offre={suivisEnPromo[0]} onPress={() => ouvrirOffre(suivisEnPromo[0])} />
        )}

        {/* 2 produits : deux cartes côte à côte */}
        {!chargementPromos && !erreurPromos && suivisEnPromo.length === 2 && (
          <View style={styles.deuxColonnes}>
            {suivisEnPromo.map((o) => (
              <CartePromo key={o.id} offre={o} pleineLargeur onPress={() => ouvrirOffre(o)} />
            ))}
          </View>
        )}

        {/* 3 produits ou plus : le carrousel */}
        {!chargementPromos && !erreurPromos && suivisEnPromo.length >= 3 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carrousel}>
            {suivisEnPromo.map((o) => <CartePromo key={o.id} offre={o} onPress={() => ouvrirOffre(o)} />)}
          </ScrollView>
        )}
      </View>
    </>
  );
}

// Carte d'un repas : même gabarit que les cartes de « Promos suivies »
//   large     → 1 repas : photo à gauche (comme CartePromoLarge), texte à droite, flèche
//   moitie    → 2 repas : photo en haut, partage la largeur (comme 2 promos)
//   carrousel → 3 repas et plus : photo en haut, largeur fixe 148 (comme le carrousel de promos)
// Le point de couleur reprend la couleur du repas dans le Calendrier.
function CarteRepas({ repas: e, mode, onPress }: {
  repas: MealPlanEntry; mode: "large" | "moitie" | "carrousel"; onPress: () => void;
}) {
  const aRecette = !!e.recipe_id && !recipeUnavailable(e);
  const libelle = MEAL_LABELS[e.meal];
  const couleur = MEAL_COLORS[e.meal].dot;
  const large = mode === "large";

  const photo = e.recipe_image_url ? (
    <Image source={{ uri: e.recipe_image_url }} style={large ? styles.photoLarge : styles.photoRepas} resizeMode="cover" accessible={false} />
  ) : (
    <View style={[large ? styles.photoLarge : styles.photoRepas, { backgroundColor: couleur }]}>
      <MaterialCommunityIcons name="silverware-fork-knife" size={28} color="white" accessible={false} />
    </View>
  );

  const texte = (
    <>
      <View style={styles.ligneSurtitre}>
        <View style={[styles.pointRepas, { backgroundColor: couleur }]} />
        <Text style={styles.surtitre} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {e.is_leftover ? "RESTES · " : ""}{libelle.toUpperCase()}
        </Text>
      </View>
      <Text style={styles.nomPromo} numberOfLines={2} maxFontSizeMultiplier={1.2}>{mealName(e)}</Text>
    </>
  );

  return (
    <Pressable accessibilityRole="button"
      accessibilityLabel={`${libelle}, ${mealName(e)}${aRecette ? ", voir la recette" : ""}`}
      onPress={onPress}
      style={({ pressed }) => [
        large ? styles.carteLarge : styles.cartePromo,
        mode === "moitie" && styles.cartePromoFlexible,
        pressed && styles.appuye,
      ]}>
      {photo}
      {large ? (
        <>
          <View style={{ flex: 1, gap: 3 }}>{texte}</View>
          <MaterialCommunityIcons name="chevron-right" size={22} color={c.muted} accessible={false} />
        </>
      ) : (
        <View style={styles.infosPromo}>{texte}</View>
      )}
    </Pressable>
  );
}

// Petite carte : photo, rabais, nom, magasin, prix promo.
// pleineLargeur = partage la largeur avec une autre carte (cas de 2 produits)
function CartePromo({ offre, onPress, pleineLargeur = false }: { offre: Offer; onPress: () => void; pleineLargeur?: boolean }) {
  const pct = rabais(offre);
  const prix = prixPromo(offre);
  const base = prixRegulier(offre);
  return (
    <Pressable accessibilityRole="button"
      accessibilityLabel={`${offre.product_name}, ${storeName(offre.retailer)}${prix ? `, ${enDollars(prix)}` : ""}`}
      onPress={onPress} style={({ pressed }) => [styles.cartePromo, pleineLargeur && styles.cartePromoFlexible, pressed && styles.appuye]}>
      <View style={styles.photoPromo}>
        {offre.image_url ? (
          <Image source={{ uri: offre.image_url }} style={styles.imagePromo} resizeMode="contain" accessible={false} />
        ) : (
          <MaterialCommunityIcons name="tag-outline" size={28} color={ORANGE_FONCE} accessible={false} />
        )}
        {pct !== null && <PastilleRabais pct={pct} style={styles.pastille} />}
      </View>
      <View style={styles.infosPromo}>
        <Text style={styles.nomPromo} numberOfLines={2}>{offre.product_name}</Text>
        <Text style={styles.detail}>{storeName(offre.retailer)}</Text>
        {/* Option A : prix + ancien prix barré sur la même ligne */}
        {prix !== null && <View style={styles.lignePrix}>
          <Text style={styles.prixPromo}>{enDollars(prix)}</Text>
          {base !== null && base > prix && <Text style={styles.prixBarre}>{enDollars(base)}</Text>}
        </View>}
      </View>
    </Pressable>
  );
}

// Grande carte pour un seul produit : photo à gauche, tout le détail à droite
function CartePromoLarge({ offre, onPress }: { offre: Offer; onPress: () => void }) {
  const pct = rabais(offre);
  const prix = prixPromo(offre);
  const base = prixRegulier(offre);
  return (
    <Pressable accessibilityRole="button"
      accessibilityLabel={`${offre.product_name}, ${storeName(offre.retailer)}${prix ? `, ${enDollars(prix)}` : ""}`}
      onPress={onPress} style={({ pressed }) => [styles.carteLarge, pressed && styles.appuye]}>
      <View style={styles.photoLarge}>
        {offre.image_url ? (
          <Image source={{ uri: offre.image_url }} style={styles.imagePromo} resizeMode="contain" accessible={false} />
        ) : (
          <MaterialCommunityIcons name="tag-outline" size={32} color={ORANGE_FONCE} accessible={false} />
        )}
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={styles.magasin}>{storeName(offre.retailer).toUpperCase()}</Text>
        <Text style={styles.nomPromo} numberOfLines={2}>{offre.product_name}</Text>
        <View style={styles.lignePrix}>
          {prix !== null && <Text style={styles.prixPromo}>{enDollars(prix)}</Text>}
          {base !== null && prix !== null && base > prix && <Text style={styles.prixBarre}>{enDollars(base)}</Text>}
          {pct !== null && <PastilleRabais pct={pct} style={styles.pastilleEnLigne} />}
        </View>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={22} color={c.muted} accessible={false} />
    </Pressable>
  );
}

// Étiquette « −48 % » avec la même couleur que sur la page Promos
// (rouge foncé pour un gros rabais → jaune pour un petit), grâce à deal() de components/deal.
function PastilleRabais({ pct, style }: { pct: number; style: object }) {
  const niveau = deal(pct);
  return (
    <View style={[style, niveau && { backgroundColor: niveau.background }]}>
      <Text style={[styles.textePastille, niveau && { color: niveau.color }]}>−{pct} %</Text>
    </View>
  );
}

// Titre d'une section + son lien en haut à droite (« Ma semaine › », « Tout voir › »)
// La flèche › dit tout de suite que c'est un lien ; même style dans toutes les sections.
function TitreSection({ titre, lien, onLien }: { titre: string; lien?: string; onLien?: () => void }) {
  return (
    <View style={styles.titreSectionLigne}>
      <Text accessibilityRole="header" style={styles.titreSection}>{titre}</Text>
      {lien && onLien && (
        <Pressable accessibilityRole="button" accessibilityLabel={lien} onPress={onLien} hitSlop={10}
          style={({ pressed }) => [styles.lienLigne, pressed && styles.appuye]}>
          <Text style={styles.lien} maxFontSizeMultiplier={1.2}>{lien}</Text>
          <MaterialCommunityIcons name="chevron-right" size={18} color={c.green} accessible={false} />
        </Pressable>
      )}
    </View>
  );
}

// Toutes les cartes de l'Accueil : fond blanc, coins 16, cette même ombre
const OMBRE = {
  shadowColor: "#1a2e22",
  shadowOpacity: 0.06,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
};

const styles = StyleSheet.create({
  // En-tête plus compact (avant : date 14, « Bonjour » 28, avatar 46)
  header: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  greeting: { flex: 1 },
  // Blanc : le vert pâle d'avant se confondait avec le nouveau fond
  boutonProfil: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'white', ...OMBRE },
  date: { fontFamily: "DMSans_500Medium", fontSize: 13, lineHeight: 17, color: c.muted },
  salut: { fontFamily: "DMSans_700Bold", fontSize: 22, lineHeight: 28, color: c.ink },

  // marginTop négatif : l'écran met 20 entre chaque bloc ; on le ramène à ~14 entre les sections
  section: { gap: 10, marginTop: -6 },
  titreSectionLigne: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  titreSection: { fontFamily: "DMSans_700Bold", fontSize: 19, lineHeight: 25, color: c.ink },
  lien: { fontFamily: "DMSans_700Bold", fontSize: 14, lineHeight: 19, color: c.green },
  lienLigne: { flexDirection: "row", alignItems: "center", marginRight: -4 },  // -4 : la flèche s'aligne sur le bord des cartes

  carte: { backgroundColor: "white", borderRadius: 16, padding: 16, gap: 12, ...OMBRE },
  carteLigne: { backgroundColor: "white", borderRadius: 16, padding: 12, flexDirection: "row", alignItems: "center", gap: 14, ...OMBRE },
  appuye: { opacity: 0.75 },
  titreCarte: { fontFamily: "DMSans_700Bold", fontSize: 16, lineHeight: 22, color: c.ink },
  // « Aucune promo cette semaine » : carte plus basse
  carteCourte: { paddingVertical: 10, gap: 12 },
  tuileCourte: { width: 36, height: 36, borderRadius: 10 },
  nomCourt: { fontFamily: "DMSans_700Bold", fontSize: 14.5, lineHeight: 19, color: c.ink },
  texteDoux: { fontFamily: "DMSans_500Medium", fontSize: 14, lineHeight: 19, color: c.muted },

  vignette: { width: 72, height: 72, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: c.light },

  // Repas du jour : mêmes cartes que les promos suivies (cartePromo, infosPromo, nomPromo, carteLarge, photoLarge)
  photoRepas: { width: "100%", height: 82, alignItems: "center", justifyContent: "center", backgroundColor: c.light },
  ligneSurtitre: { flexDirection: "row", alignItems: "center", gap: 5 },
  pointRepas: { width: 7, height: 7, borderRadius: 4 },
  vignetteVide: { backgroundColor: "transparent", borderWidth: 1.5, borderStyle: "dashed", borderColor: c.border },
  surtitre: { fontFamily: "DMSans_700Bold", fontSize: 12, lineHeight: 16, color: c.green, letterSpacing: 0.4 },
  nom: { fontFamily: "DMSans_700Bold", fontSize: 16, lineHeight: 22, color: c.ink },
  detail: { fontFamily: "DMSans_500Medium", fontSize: 13, lineHeight: 18, color: c.muted },

  ligneIcone: { flexDirection: "row", alignItems: "center", gap: 12 },

  ligneListe: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  separateur: { borderBottomWidth: 1, borderBottomColor: c.border },
  tuileIcone: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.light },
  cout: { fontFamily: "DMSans_700Bold", fontSize: 14, lineHeight: 19, color: c.ink },

  boutonVert: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: c.green, borderRadius: 12, minHeight: 46, paddingHorizontal: 16 },
  texteBoutonVert: { fontFamily: "DMSans_700Bold", fontSize: 15, lineHeight: 20, color: "white" },

  // Promos : carrousel (3+), deux colonnes (2), carte large (1)
  carrousel: { gap: 12, paddingVertical: 4, paddingRight: 4 },
  deuxColonnes: { flexDirection: "row", gap: 12 },
  cartePromo: { width: 148, backgroundColor: "white", borderRadius: 16, overflow: "hidden", ...OMBRE },
  cartePromoFlexible: { width: undefined, flex: 1 },
  // Option A : fond blanc comme les photos des magasins (plus de cadre beige), fine ligne sous la photo
  photoPromo: { height: 104, backgroundColor: "white", alignItems: "center", justifyContent: "center", borderBottomWidth: 1, borderBottomColor: "#eef1ec" },
  imagePromo: { width: "94%", height: "94%" },
  pastille: { position: "absolute", top: 8, left: 8, backgroundColor: ORANGE_PALE, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  pastilleEnLigne: { backgroundColor: ORANGE_PALE, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  textePastille: { fontFamily: "DMSans_700Bold", fontSize: 12, lineHeight: 16, color: ORANGE_FONCE },
  infosPromo: { padding: 10, gap: 2 },
  nomPromo: { fontFamily: "DMSans_700Bold", fontSize: 14, lineHeight: 19, color: c.ink, minHeight: 38 },
  prixPromo: { fontFamily: "DMSans_700Bold", fontSize: 16, lineHeight: 21, color: PRIX_PROMO, marginTop: 2 },

  carteLarge: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: "white", borderRadius: 16, padding: 12, ...OMBRE },
  photoLarge: { width: 96, height: 96, borderRadius: 16, backgroundColor: "white", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  magasin: { fontFamily: "DMSans_700Bold", fontSize: 11, lineHeight: 14, color: c.green, letterSpacing: 0.5 },
  lignePrix: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  prixBarre: { fontFamily: "DMSans_500Medium", fontSize: 13, lineHeight: 18, color: c.muted, textDecorationLine: "line-through" },
});