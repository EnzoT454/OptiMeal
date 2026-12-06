import { useAuth } from '../context/AuthContext';
import ShoppingPeriodSheet from '../components/ShoppingPeriodSheet';
import { useShoppingPeriod } from '../components/lists/useShoppingPeriod';
import { shoppingPeriodLabel } from '../services/shoppingPeriod';
import { shoppingListDestination } from '../services/shoppingNavigation';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, Animated, Image, Pressable, ScrollView, StyleSheet, Text, View,
  type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useFocusEffect, useNavigation, type NavigationProp } from "@react-navigation/native";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { MealPlanEntry, MealType, RecipeSummary } from "../types/api";
import AddMealSheet from "../components/AddMealSheet";
import MealActionsSheet, { type Placement } from "../components/MealActionsSheet";
import MonthGrid, { semainesDuMois } from "../components/MonthGrid";
import { RecipeButton, RecipeScreen, RecipeTitle, recipeColors, recipeStyles } from "../components/recipes";
import EpicerieSemaine from "../components/EpicerieSemaine";
import type { MainTabParams } from "../types/navigation";

// Le texte du calendrier grandit au maximum de 20 % avec la taille de police du téléphone,
// sinon les lignes deviennent énormes (on garde quand même un peu d'accessibilité).
const MAX = 1.2;
import {
  MEALS, MEAL_COLORS, MEAL_LABELS,
  addDays, addEntry, dayName, getPlan, mealName, mondayOf, recipeUnavailable, removeEntry, toISODate, updateEntry,
} from "../components/planning";

// Le jeudi décide à quel mois appartient une semaine (ex. 28 oct. – 3 nov. = novembre)
const jeudiDe = (lundi: Date) => addDays(lundi, 3);

// La semaine à afficher quand on arrive sur un mois : celle d'aujourd'hui si c'est ce mois-ci,
// sinon la première semaine du mois
function premiereSemaine(mois: Date): Date {
  const auj = new Date();
  if (auj.getFullYear() === mois.getFullYear() && auj.getMonth() === mois.getMonth()) return mondayOf(auj);
  const lundi = mondayOf(new Date(mois.getFullYear(), mois.getMonth(), 1));
  return jeudiDe(lundi).getMonth() === mois.getMonth() ? lundi : addDays(lundi, 7);
}

const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
// « 2 – 8 nov. » ou « 26 oct. – 1 nov. » (court, pour tenir sur une ligne)
function titreSemaine(lundi: Date): string {
  const dim = addDays(lundi, 6);
  return lundi.getMonth() === dim.getMonth()
    ? `${lundi.getDate()} – ${dim.getDate()} ${MOIS_COURTS[dim.getMonth()]}`
    : `${lundi.getDate()} ${MOIS_COURTS[lundi.getMonth()]} – ${dim.getDate()} ${MOIS_COURTS[dim.getMonth()]}`;
}

// « Cette semaine », « Semaine prochaine », « Dans 3 semaines », « Il y a 2 semaines »…
function semaineRelative(lundi: Date): string {
  const ecart = Math.round((lundi.getTime() - mondayOf(new Date()).getTime()) / (7 * 24 * 3600 * 1000));
  if (ecart === 0) return "Cette semaine";
  if (ecart === 1) return "Semaine prochaine";
  if (ecart === -1) return "Semaine dernière";
  return ecart > 0 ? `Dans ${ecart} semaines` : `Il y a ${-ecart} semaines`;
}

// La semaine des repas et la période d’épicerie sont indépendantes.
export default function CalendarScreen({ vue: vueDemandee }: { vue?: "repas" | "epicerie" } = {}) {
  const navigation = useNavigation<NavigationProp<MainTabParams>>();
  const { session } = useAuth();
  const user = session?.user.id ?? null;


  // ---- L'état de l'écran ----
  const [lundi, setLundi] = useState(() => mondayOf(new Date()));    // la semaine affichée
  const [mois, setMois] = useState(() => new Date());                // le mois de la grille
  const [moisOuvert, setMoisOuvert] = useState(false);                // fermé au départ : seulement la semaine
  const [entries, setEntries] = useState<MealPlanEntry[]>([]);        // tous les repas du mois
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [jourAjout, setJourAjout] = useState<Date | null>(null);        // panneau « ajouter » (null = fermé)
  const [repasOuvert, setRepasOuvert] = useState<MealPlanEntry | null>(null); // menu du repas (null = fermé)

  // ---- Pour défiler jusqu'au jour touché et l'allumer ----
  const defilement = useRef<ComponentRef<typeof ScrollView>>(null);                 // le ScrollView de l'écran
  const positions = useRef<Record<string, number>>({});       // "2026-12-03" → position du jour dans la liste
  const listeY = useRef<number | null>(null);                  // position de la liste dans l'écran
  const cible = useRef<string | null>(null);                   // le jour où on doit aller (null = rien à faire)
  const lueur = useRef(new Animated.Value(0)).current;         // le vert pâle qui s'allume puis s'éteint
  const dernierY = useRef(0);                                   // pour savoir si on défile vers le haut ou le bas

  // ---- Charger les repas du mois : une requête par semaine de la grille (4 à 6), en même temps ----
  // (la semaine affichée est toujours dans la grille, donc une seule source pour les points ET la liste)
  // Recharger aussi au retour d'un autre onglet, après publication ou suppression d'une recette.
  useFocusEffect(useCallback(() => {
    let annule = false;
    setChargement(true);
    setErreur(null);
    setEntries([]);
    positions.current = {};          // la liste va être redessinée : les anciennes positions ne valent plus
    setRepasOuvert(null);
    Promise.all(semainesDuMois(mois).map((s) => getPlan(toISODate(s[0]))))
      .then((plans) => { if (!annule) setEntries(plans.flatMap((p) => p.entries)); })
      .catch(() => { if (!annule) setErreur("Impossible de charger le calendrier."); })
      .finally(() => { if (!annule) setChargement(false); });
    return () => { annule = true; };
  }, [mois.getFullYear(), mois.getMonth(), user]));

  // ---- Repas | Épicerie ----
  const [vue, setVue] = useState<"repas" | "epicerie">("repas");
  const shoppingPeriod = useShoppingPeriod(user);
  const [periodPicker, setPeriodPicker] = useState<string | null>(null);
  const openPeriodPicker = () => setPeriodPicker(user);
  // (ajoutés APRÈS les autres états pour ne pas décaler les numéros utilisés dans les tests)
  const [pastilleMini, setPastilleMini] = useState(false);        // true = seulement l'icône 🧺 (on défile vers le bas)
  const [jourAllume, setJourAllume] = useState<string | null>(null); // le jour qui s'allume 2 s
  // Les jours passés de CETTE semaine sont des petites lignes ; ceux qu'on a ouverts sont ici ("2026-12-01"…)
  const [passesOuverts, setPassesOuverts] = useState<string[]>([]);


  // L'Accueil peut ouvrir directement l'épicerie : navigate("Calendrier", { vue: "epicerie" })
  useEffect(() => {
    if (vueDemandee) {
      setVue(vueDemandee);
      navigation.setParams?.({ vue: undefined }); // pour que ça remarche la prochaine fois
    }
  }, [vueDemandee]);

  // ---- Naviguer ----
  function allerSemaine(nouveauLundi: Date) {   // flèches de la semaine
    setLundi(nouveauLundi);
    // La grille ne change de mois que si la nouvelle semaine n'y est plus
    const visible = semainesDuMois(mois).some((s) => toISODate(s[0]) === toISODate(nouveauLundi));
    if (!visible) setMois(jeudiDe(nouveauLundi));
  }

  function changerMois(decalage: number) {      // flèches du mois
    const nouveau = new Date(mois.getFullYear(), mois.getMonth() + decalage, 1);
    setMois(nouveau);
    setLundi(premiereSemaine(nouveau));
  }

  function allerAuJour(jour: Date) {            // toucher un jour dans la grille ou dans la bande de la semaine
    setLundi(mondayOf(jour));
    if (jour.getMonth() !== mois.getMonth()) setMois(jour); // jour gris d'un autre mois
    setMoisOuvert(false);                       // le mois se referme : on voit les repas de la semaine
    // Un jour passé de cette semaine : déplier les jours passés pour qu'on le voie
    const isoJour = toISODate(jour);
    if (isoJour < toISODate(new Date())) setPassesOuverts((avant) => avant.includes(isoJour) ? avant : [...avant, isoJour]);
    // Puis on défile jusqu'à ce jour et on l'allume. On attend un peu que l'écran se redessine
    // (le mois qui se referme change la position de la liste). Si les repas sont encore en train
    // de charger, c'est le onLayout du jour qui s'en chargera quand il apparaîtra.
    cible.current = toISODate(jour);
    setTimeout(defilerVersCible, 250);
  }

  // Défiler jusqu'au jour « cible » s'il est déjà affiché, puis l'allumer
  function defilerVersCible() {
    const iso = cible.current;
    if (iso === null || listeY.current === null || positions.current[iso] === undefined) return;
    cible.current = null;
    defilement.current?.scrollTo({ y: Math.max(0, listeY.current + positions.current[iso] - 8), animated: true });
    setJourAllume(iso);
    lueur.stopAnimation();
    lueur.setValue(0);
    Animated.sequence([
      Animated.delay(250),                                                        // le temps de défiler
      Animated.timing(lueur, { toValue: 1, duration: 150, useNativeDriver: true }),
      Animated.delay(500),
      Animated.timing(lueur, { toValue: 0, duration: 900, useNativeDriver: true }), // s'éteint doucement
    ]).start(() => setJourAllume(null));
  }

  // La pastille se réduit quand on descend, et reprend son texte quand on remonte (ou en haut de l'écran)
  function suivreDefilement(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const y = e.nativeEvent.contentOffset.y;
    const ecart = y - dernierY.current;
    if (Math.abs(ecart) < 8) return;            // ignorer les tout petits mouvements
    dernierY.current = y;
    const mini = y > 40 && ecart > 0;
    if (mini !== pastilleMini) setPastilleMini(mini);
  }

  function allerAujourdhui() {
    setLundi(mondayOf(new Date()));
    setMois(new Date());                         // le vrai mois d'aujourd'hui
  }

  // ---- Modifier la liste locale (sans tout recharger) ----
  const remplacer = (nouveau: MealPlanEntry) =>
    setEntries((avant) => avant.map((e) => (e.id === nouveau.id ? nouveau : e)));
  const ajouterLocal = (nouveau: MealPlanEntry) => setEntries((avant) => [...avant, nouveau]);

  // ---- Ajouter un repas (appelé par le + d'une recette dans le panneau) ----
  // Le panneau reste ouvert : on peut ajouter plusieurs plats. Renvoie le repas créé, ou null si erreur.
  async function ajouter(meal: MealType, recette: RecipeSummary | null, texte: string, portions: number): Promise<MealPlanEntry | null> {
    if (jourAjout === null) return null;
    try {
      const nouveau = await addEntry({
        date: toISODate(jourAjout),
        meal,
        recipe_id: recette ? recette.id : null,
        recipe_name: recette ? recette.name : null,
        free_text: recette ? null : texte,
        servings: portions,
      });
      ajouterLocal(nouveau);
      return nouveau;
    } catch {
      return null;
    }
  }

  // ---- Retirer un repas depuis le panneau (toucher le ✓) ----
  async function retirerDuPanneau(id: string): Promise<boolean> {
    try {
      await removeEntry(id);
      setEntries((avant) => avant.filter((e) => e.id !== id));
      return true;
    } catch {
      return false;
    }
  }

  // ---- Les actions du menu d'un repas ----
  async function changerPortions(portions: number) {
    if (repasOuvert === null) return;
    try {
      const nouveau = await updateEntry(repasOuvert.id, { servings: portions });
      remplacer(nouveau);
      setRepasOuvert(nouveau); // le menu montre le nouveau nombre
    } catch {
      setErreur("Impossible de changer les portions.");
    }
  }

  async function placer(action: Placement, date: string, meal: MealType) {
    const r = repasOuvert;
    if (r === null) return;
    if (action !== "deplacer" && recipeUnavailable(r)) return;
    try {
      if (action === "deplacer") {
        remplacer(await updateEntry(r.id, { date, meal }));
      } else {
        // « restes » et « dupliquer » créent un nouveau repas avec la même recette
        ajouterLocal(await addEntry({
          date, meal,
          recipe_id: r.recipe_id,
          recipe_name: r.recipe_name,
          free_text: r.free_text,
          servings: r.servings,
          is_leftover: action === "restes" ? true : r.is_leftover,
        }));
      }
      setRepasOuvert(null);
    } catch {
      setErreur("Impossible de faire cette action.");
    }
  }

  async function retirer() {
    const r = repasOuvert;
    if (r === null) return;
    try {
      await removeEntry(r.id);
      setEntries((avant) => avant.filter((e) => e.id !== r.id));
      setRepasOuvert(null);
    } catch {
      setErreur("Impossible de retirer ce repas.");
    }
  }

  function voirRecette(recipeId: string) {
    if (!repasOuvert || recipeUnavailable(repasOuvert) || repasOuvert.recipe_id !== recipeId) return;
    setRepasOuvert(null);
    navigation.navigate("Recettes", { screen: "Detail", params: { id: recipeId }, initial: false });
  }

  // ---- Ce qu'on affiche ----
  const aujourdhui = toISODate(new Date());
  const jours = Array.from({ length: 7 }, (_, i) => addDays(lundi, i));
  const debut = toISODate(lundi);
  const fin = toISODate(addDays(lundi, 6));
  const nbRepas = entries.filter((e) => e.date >= debut && e.date <= fin).length;
  const cetteSemaine = toISODate(mondayOf(new Date())) === debut;
  // Jours passés : seulement dans la semaine en cours (une ancienne semaine s'affiche en entier)
  const estPasse = (iso: string) => cetteSemaine && iso < aujourdhui;
  const ouvrirPasse = (iso: string) => setPassesOuverts((avant) => [...avant, iso]);
  const fermerPasse = (iso: string) => setPassesOuverts((avant) => avant.filter((j) => j !== iso));

  // Les points de la grille : "2026-11-03" → ["dejeuner", "souper"]
  const points: Record<string, MealType[]> = {};
  for (const e of entries) points[e.date] = [...(points[e.date] ?? []), e.meal];

  const entete = <>
      <RecipeTitle>Calendrier</RecipeTitle>

      {/* ---- Repas | Épicerie de la période choisie ---- */}
      <View style={styles.selecteur} accessibilityRole="tablist">
        {(["repas", "epicerie"] as const).map((v) => {
          const choisi = vue === v;
          return (
            <Pressable key={v} onPress={() => setVue(v)} accessibilityRole="tab" accessibilityState={{ selected: choisi }}
              style={[styles.option, choisi && styles.optionChoisie]}>
              <Text style={[styles.optionTexte, choisi && styles.optionTexteChoisi]} maxFontSizeMultiplier={MAX}>
                {v === "repas" ? "Repas" : "Épicerie"}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {/* ---- « Novembre ⌃ » (+ la grille) : seulement dans Repas ---- */}
      {vue === "repas" && (
        <MonthGrid
          mois={mois}
          choisi={debut}
          points={points}
          ouvert={moisOuvert}
          onBasculer={() => setMoisOuvert(!moisOuvert)}
          onMois={changerMois}
          onJour={allerAuJour}
          onSemaine={(decalage) => allerSemaine(addDays(lundi, 7 * decalage))}
          titreSemaine={titreSemaine(lundi)}
          sousTitre={`${semaineRelative(lundi)} · ${nbRepas === 0 ? "aucun repas" : `${nbRepas} repas`}`}
          estAujourdhui={cetteSemaine}
          onAujourdhui={allerAujourdhui}
        />
      )}

      {/* Le titre hebdomadaire reste sous le mois ouvert dans Repas. */}
      {(vue === "repas" && moisOuvert) && <View style={styles.semaine}>
        <Pressable onPress={() => allerSemaine(addDays(lundi, -7))} hitSlop={12} style={styles.fleche} accessibilityLabel="Semaine précédente">
          <Ionicons name="chevron-back" size={18} color={recipeColors.green} />
        </Pressable>
        <View style={{ flex: 1, alignItems: "center" }}>
          <Text style={styles.semaineTitre} numberOfLines={1} maxFontSizeMultiplier={MAX}>{titreSemaine(lundi)}</Text>
          <Text style={recipeStyles.note} maxFontSizeMultiplier={MAX}>
            {semaineRelative(lundi)} · {nbRepas === 0 ? "aucun repas" : `${nbRepas} repas`}
          </Text>
        </View>
        <Pressable onPress={() => allerSemaine(addDays(lundi, 7))} hitSlop={12} style={styles.fleche} accessibilityLabel="Semaine suivante">
          <Ionicons name="chevron-forward" size={18} color={recipeColors.green} />
        </Pressable>
      </View>}

    </>;

  const picker = periodPicker !== null && periodPicker === user && <ShoppingPeriodSheet key={user}
    initial={shoppingPeriod.period ?? { start_date: debut, end_date: fin }} error={shoppingPeriod.error}
    onClose={() => setPeriodPicker(null)} onConfirm={async period => {
      const saved = await shoppingPeriod.select(period);
      if (saved) { setPeriodPicker(null); setVue('epicerie'); }
      return saved;
    }} />;
  const previewButton = <View style={{ padding: 12, backgroundColor: recipeColors.background }}>
    <RecipeButton title="Aperçu liste d’épicerie" style={{ borderRadius: 16, minHeight: 52 }} disabled={!shoppingPeriod.ready} onPress={openPeriodPicker}
      leadingIcon={<Ionicons name="basket-outline" size={22} color="white" />} />
  </View>;
  // La pastille flottante (vue Repas) : remplace le gros bouton du bas, ouvre la même fenêtre de période
  const pastille = <Pressable onPress={openPeriodPicker} disabled={!shoppingPeriod.ready}
    accessibilityRole="button" accessibilityLabel="Aperçu liste d’épicerie"
    accessibilityHint="Choisis une période pour voir ta liste d’épicerie."
    style={({ pressed }) => [styles.pastille, pastilleMini && styles.pastilleMini,
      (!shoppingPeriod.ready || pressed) && { opacity: shoppingPeriod.ready ? 0.85 : 0.5 }]}>
    <Ionicons name="basket-outline" size={20} color="white" />
    {!pastilleMini && <Text style={styles.pastilleTexte} numberOfLines={1} maxFontSizeMultiplier={MAX}>Aperçu épicerie</Text>}
  </Pressable>;
  if (vue === 'epicerie') {
    const periodHeader = <>{entete}
      {shoppingPeriod.period ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={[recipeStyles.sectionTitle, { flex: 1, textAlign: 'center' }]}>{shoppingPeriodLabel(shoppingPeriod.period)}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Modifier la période" accessibilityHint="Ouvre le calendrier pour choisir les dates de début et de fin."
          accessibilityState={{ disabled: !shoppingPeriod.ready }} disabled={!shoppingPeriod.ready} onPress={openPeriodPicker}
          style={({ pressed }) => ({ minWidth: 48, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: recipeColors.light, opacity: pressed ? 0.65 : 1 })}>
          <Ionicons name="pencil-outline" size={20} color={recipeColors.green} accessible={false} />
        </Pressable>
      </View> : <RecipeButton title="Choisir une période" variant="neutral" disabled={!shoppingPeriod.ready} onPress={openPeriodPicker} />}
      {!!shoppingPeriod.error && !periodPicker && <Text style={styles.erreur}>{shoppingPeriod.error}</Text>}
      {picker}
    </>;
    if (!shoppingPeriod.ready) return <RecipeScreen compact>{entete}<ActivityIndicator accessibilityLabel="Chargement de la période" color={recipeColors.green} /></RecipeScreen>;
    if (shoppingPeriod.period) return <EpicerieSemaine key={user} header={periodHeader} period={shoppingPeriod.period}
      onOpen={id => navigation.navigate('Liste', shoppingListDestination(id))} />;
    return <RecipeScreen compact footer={previewButton}>{periodHeader}
      <View style={[recipeStyles.notice, { gap: 12 }]}>
        <Ionicons name="basket-outline" size={32} color={recipeColors.green} />
        <Text style={recipeStyles.sectionTitle}>Prépare ton épicerie</Text>
        <Text style={recipeStyles.body}>Ajoute des plats dans le calendrier, puis choisis une période pour voir un aperçu de ta liste d’épicerie.</Text>
      </View>
    </RecipeScreen>;
  }

  return (
    <RecipeScreen compact scrollRef={defilement} onScroll={suivreDefilement} flottant={pastille}>
      {entete}
      {picker}

      {vue === "repas" && (<>
        {chargement && <ActivityIndicator color={recipeColors.green} style={{ marginTop: 12 }} />}
        {erreur !== null && (
          <View style={recipeStyles.notice}>
            <Text style={styles.erreur} maxFontSizeMultiplier={MAX}>{erreur}</Text>
          </View>
        )}

        {/* ---- Les 7 jours de la semaine, d'un bord à l'autre ---- */}
        {!chargement && (
          <View style={styles.liste} onLayout={(e) => { listeY.current = e.nativeEvent.layout.y; defilerVersCible(); }}>
            {jours.map((jour, i) => {
              const iso = toISODate(jour);
              const passe = estPasse(iso);
              const replie = passe && !passesOuverts.includes(iso);
              const estAujourdhui = iso === aujourdhui;
              const repasDuJour = entries
                .filter((e) => e.date === iso)
                .sort((a, b) => MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal));

              // Jour passé replié : une petite ligne (date, points de couleur, « 3 repas »). Toucher = l'ouvrir.
              if (replie) return (
                <Pressable key={iso} onPress={() => ouvrirPasse(iso)} accessibilityRole="button"
                  accessibilityLabel={`${dayName(jour)} ${jour.getDate()}, jour passé, ${repasDuJour.length === 0 ? "aucun repas" : `${repasDuJour.length} repas`}`}
                  accessibilityHint="Affiche les repas de ce jour."
                  style={({ pressed }) => [styles.jourReplie, i > 0 && styles.separateur, pressed && { opacity: 0.7 }]}>
                  <View style={styles.date}>
                    <Text style={styles.chiffreReplie} maxFontSizeMultiplier={MAX}>{jour.getDate()}</Text>
                    <Text style={styles.jourNom} maxFontSizeMultiplier={MAX}>{dayName(jour).toLowerCase()}</Text>
                  </View>
                  <View style={styles.points}>
                    {repasDuJour.slice(0, 6).map((e) => <View key={e.id} style={[styles.point, { backgroundColor: MEAL_COLORS[e.meal].dot }]} />)}
                  </View>
                  <Text style={styles.replieTexte} numberOfLines={1} maxFontSizeMultiplier={MAX}>
                    {repasDuJour.length === 0 ? "aucun repas" : `${repasDuJour.length} repas`}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={recipeColors.muted} />
                </Pressable>
              );

              return (
                <View key={iso} style={[styles.jour, i > 0 && styles.separateur]}
                  onLayout={(e) => { positions.current[iso] = e.nativeEvent.layout.y; defilerVersCible(); }}>
                  {/* Le vert pâle qui s'allume quand on vient de toucher ce jour */}
                  {jourAllume === iso && <Animated.View pointerEvents="none" style={[styles.lueur, { opacity: lueur }]} />}
                  {/* Gros chiffre + jour de la semaine */}
                  <View style={styles.date}>
                    <View style={[styles.rond, estAujourdhui && styles.rondAujourdhui]}>
                      <Text style={[styles.chiffre, estAujourdhui && { color: "white" }]} maxFontSizeMultiplier={MAX}>{jour.getDate()}</Text>
                    </View>
                    <Text style={[styles.jourNom, estAujourdhui && { color: recipeColors.green }]} maxFontSizeMultiplier={MAX}>
                      {dayName(jour).toLowerCase()}
                    </Text>
                  </View>

                  {/* Les repas ; un jour vide montre une petite ligne « + Ajouter un repas » */}
                  <View style={styles.repas}>
                    {repasDuJour.map((e) => (
                      <CarteRepas key={e.id} repas={e} onPress={() => setRepasOuvert(e)} />
                    ))}
                    {repasDuJour.length === 0 && (
                      <Pressable onPress={() => setJourAjout(jour)} accessibilityRole="button"
                        accessibilityLabel={`Ajouter un repas le ${jour.getDate()}`}
                        style={({ pressed }) => [styles.ajoutVide, pressed && { opacity: 0.7 }]}>
                        <Ionicons name="add" size={16} color={recipeColors.green} />
                        <Text style={styles.ajoutVideTexte} maxFontSizeMultiplier={MAX}>Ajouter un repas</Text>
                      </Pressable>
                    )}
                  </View>

                  {/* Le + à droite seulement s'il y a déjà des repas (sinon la ligne ci-dessus suffit) */}
                  {/* Jour passé ouvert : une flèche pour le replier (à la place du +) */}
                  {passe && (
                    <Pressable onPress={() => fermerPasse(iso)} hitSlop={10} style={styles.plus} accessibilityLabel={`Replier le ${jour.getDate()}`}>
                      <Ionicons name="chevron-up" size={18} color={recipeColors.green} />
                    </Pressable>
                  )}
                  {!passe && repasDuJour.length > 0 && (
                    <Pressable onPress={() => setJourAjout(jour)} hitSlop={10} style={styles.plus} accessibilityLabel={`Ajouter un repas le ${jour.getDate()}`}>
                      <Ionicons name="add" size={18} color={recipeColors.green} />
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>
        )}
        {/* De l'espace en bas : le dernier jour n'est jamais caché sous la pastille */}
        <View style={{ height: 24 }} />
      </>)}

      <AddMealSheet jour={jourAjout} onClose={() => setJourAjout(null)} onAdd={ajouter} onRemove={retirerDuPanneau}
        repasDuJour={jourAjout ? entries.filter((e) => e.date === toISODate(jourAjout)) : []} />
      <MealActionsSheet
        repas={repasOuvert}
        onClose={() => setRepasOuvert(null)}
        onVoirRecette={voirRecette}
        onPortions={changerPortions}
        onPlacer={placer}
        onRetirer={retirer}
      />
    </RecipeScreen>
  );
}

// ---- Une carte de repas : barre de couleur + photo (ou icône) + nom + « Souper · 2 p. » ----
function CarteRepas({ repas, onPress }: { repas: MealPlanEntry; onPress: () => void }) {
  const couleur = MEAL_COLORS[repas.meal];
  const icone = repas.is_leftover ? "refresh-outline" : repas.recipe_id ? "restaurant-outline" : "create-outline";

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.carte, pressed && { opacity: 0.7 }]}>
      <View style={[styles.barre, { backgroundColor: couleur.dot }]} />
      {repas.recipe_image_url ? (
        <Image source={{ uri: repas.recipe_image_url }} style={styles.photo} />
      ) : (
        <View style={[styles.photo, styles.photoVide]}>
          <Ionicons name={icone} size={16} color={recipeColors.green} />
        </View>
      )}
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={styles.carteNom} numberOfLines={1} maxFontSizeMultiplier={MAX}>{mealName(repas)}</Text>
        <Text style={[styles.carteMoment, { color: couleur.text }]} numberOfLines={1} maxFontSizeMultiplier={MAX}>
          {repas.is_leftover ? "♻ Restes · " : ""}{MEAL_LABELS[repas.meal]} · {repas.servings} p.
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  erreur: { fontFamily: "DMSans_500Medium", fontSize: 14, lineHeight: 19, color: "#b3261e" },
  // Sélecteur Repas | Épicerie (style « segmented control »)
  selecteur: { flexDirection: "row", padding: 3, borderRadius: 12, backgroundColor: recipeColors.light },
  option: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 8, borderRadius: 10 },
  optionChoisie: { backgroundColor: "white", borderWidth: 1, borderColor: recipeColors.border },
  optionTexte: { fontFamily: "DMSans_500Medium", fontSize: 14, lineHeight: 19, color: recipeColors.muted },
  optionTexteChoisi: { fontFamily: "DMSans_700Bold", color: recipeColors.ink },
  // marginHorizontal: -20 annule la marge de RecipeScreen : la liste va d'un bord à l'autre du téléphone
  liste: { backgroundColor: "white", marginHorizontal: -20, paddingHorizontal: 16 },
  semaine: { flexDirection: "row", alignItems: "center", gap: 8 },
  semaineTitre: { fontFamily: "DMSans_700Bold", fontSize: 16, lineHeight: 21, color: recipeColors.ink },
  fleche: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: recipeColors.light },
  jour: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 8, minHeight: 48 },
  separateur: { borderTopWidth: 1, borderTopColor: recipeColors.border },
  date: { width: 34, alignItems: "center" },
  rond: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  rondAujourdhui: { backgroundColor: recipeColors.green },
  chiffre: { fontFamily: "DMSans_700Bold", fontSize: 16, lineHeight: 20, color: recipeColors.ink },
  jourNom: { fontFamily: "DMSans_500Medium", fontSize: 10, lineHeight: 13, color: recipeColors.muted },
  repas: { flex: 1, gap: 6 },
  ajoutVide: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 34, paddingHorizontal: 10, borderRadius: 10,
    borderWidth: 1.5, borderStyle: "dashed", borderColor: recipeColors.border },
  ajoutVideTexte: { fontFamily: "DMSans_500Medium", fontSize: 13, lineHeight: 17, color: recipeColors.green },
  plus: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: recipeColors.light },
  carte: { flexDirection: "row", alignItems: "center", gap: 8, padding: 4, paddingLeft: 0, borderRadius: 10, backgroundColor: recipeColors.background, overflow: "hidden" },
  barre: { width: 4, alignSelf: "stretch" },
  photo: { width: 34, height: 34, borderRadius: 8 },
  photoVide: { alignItems: "center", justifyContent: "center", backgroundColor: recipeColors.light },
  carteNom: { fontFamily: "DMSans_700Bold", fontSize: 13, lineHeight: 17, color: recipeColors.ink },
  carteMoment: { fontFamily: "DMSans_500Medium", fontSize: 11, lineHeight: 14 },
  // Jour passé replié : une petite ligne
  jourReplie: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, minHeight: 40 },
  chiffreReplie: { fontFamily: "DMSans_700Bold", fontSize: 14, lineHeight: 18, color: recipeColors.muted },
  points: { flexDirection: "row", gap: 4 },
  point: { width: 7, height: 7, borderRadius: 4 },
  replieTexte: { flex: 1, fontFamily: "DMSans_500Medium", fontSize: 13, lineHeight: 17, color: recipeColors.muted },
  // La ligne du jour touché : déborde sous le padding de la liste pour aller d'un bord à l'autre
  lueur: { position: "absolute", top: 0, bottom: 0, left: -16, right: -16, backgroundColor: "#d9eed9" },
  // La pastille « Aperçu épicerie » qui flotte en bas à droite
  pastille: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, paddingHorizontal: 16, borderRadius: 24,
    backgroundColor: recipeColors.green, shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  pastilleMini: { width: 48, paddingHorizontal: 0, justifyContent: "center" },
  pastilleTexte: { fontFamily: "DMSans_700Bold", fontSize: 14, lineHeight: 18, color: "white" },
});