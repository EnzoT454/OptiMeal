import { useEffect, useState } from "react";
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../services/api";
import type { MealPlanEntry, MealType, Page, RecipeSummary } from "../types/api";
import { MEALS, MEAL_COLORS, MEAL_LABELS } from "./planning";
import { RecipeButton, recipeColors, recipeStyles } from "./recipes";

// Recettes : toutes les recettes accessibles, ou seulement les favoris (petit filtre sous la recherche)
type Mode = "recette" | "favoris";

// « au souper », « au dîner », « au déjeuner », « à la collation »
const AU_MOMENT: Record<MealType, string> = { dejeuner: "au déjeuner", diner: "au dîner", souper: "au souper", collation: "à la collation" };
const JOURS_COURTS = ["Dim.", "Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam."];
const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const dateCourte = (d: Date) => `${JOURS_COURTS[d.getDay()]} ${d.getDate()} ${MOIS_COURTS[d.getMonth()]}`;

// Le moment proposé à l'ouverture : le premier qui manque ce jour-là (souper d'abord, puis dîner, déjeuner, collation)
const ORDRE_PROPOSE: MealType[] = ["souper", "diner", "dejeuner", "collation"];
function momentPropose(deja: MealType[]): MealType {
  return ORDRE_PROPOSE.find((m) => !deja.includes(m)) ?? "souper";
}

type Props = {
  jour: Date | null;                 // null = panneau fermé
  repasDuJour: MealPlanEntry[];      // les repas déjà prévus ce jour-là (pour les ✓ et les nombres)
  onClose: () => void;
  // Ajoute TOUT DE SUITE un repas ; renvoie le repas créé (ou null si erreur)
  onAdd: (meal: MealType, recette: RecipeSummary | null, texte: string, portions: number) => Promise<MealPlanEntry | null>;
  // Retire tout de suite un repas (toucher le ✓)
  onRemove: (entryId: string) => Promise<boolean>;
};

// =====================================================================
// « Ajouter un repas » — fenêtre en deux parties bien séparées :
//   1. QUEL REPAS ?            les 4 moments (avec le nombre de plats déjà prévus)
//   2. AJOUTE DES PLATS AU …   recherche + filtre Toutes | ♥ Favoris, puis les recettes
//      Chaque recette a un + (ajoute tout de suite) ou un ✓ (déjà ajoutée : toucher = retirer).
//      Seulement des recettes (l'ancien onglet Note est enlevé : les testeurs ne le comprenaient pas).
//   EN BAS : les portions, « 2 plats ajoutés » et Terminé
// La fenêtre reste ouverte : on peut ajouter plusieurs plats, ou changer de moment.
// =====================================================================
export default function AddMealSheet({ jour, repasDuJour, onClose, onAdd, onRemove }: Props) {
  // Ordre des états (utilisé dans les tests) : 0 moment, 1 mode, 2 recherche, 3 recettes, 4 chargement,
  // 5 erreur recettes, 6 portions, 7 erreur, 8 en cours, 9 ajoutés
  const [meal, setMeal] = useState<MealType>("souper");
  const [mode, setMode] = useState<Mode>("recette");
  const [recherche, setRecherche] = useState("");
  const [recettes, setRecettes] = useState<RecipeSummary[]>([]);
  const [chargement, setChargement] = useState(false);
  const [erreurRecettes, setErreurRecettes] = useState<string | null>(null);
  const [portions, setPortions] = useState(2);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState<Set<string>>(new Set()); // recettes en train d'être ajoutées/retirées
  const [ajoutes, setAjoutes] = useState(0);                       // plats ajoutés depuis l'ouverture

  // Remettre le formulaire à zéro à chaque ouverture
  useEffect(() => {
    if (jour !== null) {
      setMeal(momentPropose(repasDuJour.map((e) => e.meal)));
      setMode("recette");
      setRecherche("");
      setPortions(2);
      setErreur(null);
      setEnCours(new Set());
      setAjoutes(0);
    }
  }, [jour]);

  // Chercher les recettes (même API que l'onglet Recettes).
  // On attend 300 ms après la dernière lettre pour ne pas appeler l'API à chaque touche.
  useEffect(() => {
    if (jour === null) return;
    let actif = true;
    setRecettes([]); setChargement(true); setErreurRecettes(null);
    const minuteur = setTimeout(() => {
      const params = new URLSearchParams({ scope: mode === "favoris" ? "favorites" : "accessible", q: recherche, limit: "20", offset: "0" });
      api<Page<RecipeSummary>>("/api/v1/recipes?" + params)
        .then((res) => { if (actif) setRecettes(res.items); })
        .catch((e) => { if (actif) setErreurRecettes(e?.message ?? "Impossible de charger les recettes."); })
        .finally(() => { if (actif) setChargement(false); });
    }, 300);
    return () => { actif = false; clearTimeout(minuteur); };
  }, [jour, mode, recherche]);

  const nbPlats = (m: MealType) => repasDuJour.filter((e) => e.meal === m).length;
  const entreeDe = (r: RecipeSummary) => repasDuJour.find((e) => e.meal === meal && e.recipe_id === r.id);

  function marquer(id: string, actif: boolean) {
    setEnCours((avant) => { const s = new Set(avant); if (actif) s.add(id); else s.delete(id); return s; });
  }

  // + : ajouter tout de suite ; ✓ : retirer tout de suite
  async function basculer(r: RecipeSummary) {
    const id = String(r.id);
    if (enCours.has(id)) return;
    setErreur(null);
    marquer(id, true);
    const existante = entreeDe(r);
    if (existante) {
      if (await onRemove(existante.id)) setAjoutes((n) => Math.max(0, n - 1));
      else setErreur("Impossible de retirer ce plat.");
    } else {
      if (await onAdd(meal, r, "", portions)) setAjoutes((n) => n + 1);
      else setErreur("Impossible d'ajouter ce plat.");
    }
    marquer(id, false);
  }

  const couleurMoment = MEAL_COLORS[meal];

  return (
    <Modal visible={jour !== null} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.fond} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Fermer" />

        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.panneau}>
          <View style={styles.poignee} />

          {/* ---- PARTIE 1 : quel repas ? ---- */}
          <View style={styles.haut}>
            <View style={styles.ligneTitre}>
              <Text style={styles.titre} maxFontSizeMultiplier={1.2}>Ajouter un repas</Text>
              {jour && <Text style={recipeStyles.note} maxFontSizeMultiplier={1.2}>{dateCourte(jour)}</Text>}
            </View>

            <Etape numero={1} texte="QUEL REPAS ?" />
            <View style={styles.moments}>
              {MEALS.map((m) => {
                const choisi = meal === m;
                const n = nbPlats(m);
                return (
                  <Pressable key={m} onPress={() => { setMeal(m); setErreur(null); }} accessibilityRole="button" accessibilityState={{ selected: choisi }}
                    accessibilityLabel={`${MEAL_LABELS[m]}${n ? `, ${n} plat${n > 1 ? "s" : ""}` : ""}`}
                    style={[styles.moment, choisi && styles.momentChoisi]}>
                    <View style={styles.momentLigne}>
                      <View style={[styles.point, { backgroundColor: MEAL_COLORS[m].dot }, choisi && { borderWidth: 1.5, borderColor: "white" }]} />
                      <Text style={[styles.momentTexte, choisi && { color: "white" }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{MEAL_LABELS[m]}</Text>
                    </View>
                    <Text style={[styles.momentNombre, choisi && { color: "#d6eadb" }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                      {n > 0 ? `${n} prévu${n > 1 ? "s" : ""}` : "aucun"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Une bande grise sépare bien les deux parties */}
          <View style={styles.separation} />

          {/* ---- PARTIE 2 : les plats ---- */}
          <View style={styles.haut}>
            <Etape numero={2} texte="AJOUTE DES PLATS" moment={AU_MOMENT[meal].toUpperCase()} couleur={couleurMoment.text} />

            <View style={styles.champ}>
              <Ionicons name="search" size={18} color={recipeColors.muted} />
              <TextInput value={recherche} onChangeText={(t) => { setRecherche(t); setErreur(null); }} placeholder="Rechercher une recette"
                placeholderTextColor={recipeColors.muted} style={styles.champTexte} accessibilityLabel="Rechercher une recette"
                returnKeyType="search" autoCorrect={false} maxFontSizeMultiplier={1.2} />
              {recherche.length > 0 && <Pressable onPress={() => setRecherche("")} hitSlop={10} accessibilityLabel="Effacer la recherche">
                <Ionicons name="close-circle" size={18} color={recipeColors.muted} />
              </Pressable>}
            </View>

            {/* Filtre : Toutes | ♥ Favoris */}
            <View style={styles.filtres}>
              {(["recette", "favoris"] as Mode[]).map((m) => {
                const choisi = mode === m;
                return (
                  <Pressable key={m} onPress={() => { setMode(m); setErreur(null); }} accessibilityRole="tab"
                    accessibilityState={{ selected: choisi }} style={[styles.filtre, choisi && styles.filtreChoisi]}>
                    {m === "favoris" && <Ionicons name={choisi ? "heart" : "heart-outline"} size={13} color={choisi ? "white" : recipeColors.green} />}
                    <Text style={[styles.filtreTexte, choisi && { color: "white" }]} maxFontSizeMultiplier={1.2}>{m === "recette" ? "Toutes" : "Favoris"}</Text>
                  </Pressable>
                );
              })}
            </View>
            {erreur !== null && <Text style={styles.erreur}>{erreur}</Text>}
          </View>

          {/* ---- La liste défile ---- */}
          <ScrollView style={styles.milieu} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
            {chargement && <ActivityIndicator color={recipeColors.green} style={{ marginTop: 8 }} />}
            {erreurRecettes !== null && <Text style={styles.erreur}>{erreurRecettes}</Text>}
            {!chargement && erreurRecettes === null && recettes.length === 0 && (
              <Text style={recipeStyles.note}>
                {recherche.trim() !== "" ? `Aucune recette « ${recherche.trim()} ».`
                  : mode === "favoris" ? "Aucun favori. Touche le cœur d'une recette dans l'onglet Recettes."
                  : "Aucune recette. Ajoute-en dans l'onglet Recettes."}
              </Text>
            )}
            {!chargement && recettes.map((r) => {
              const ajoutee = !!entreeDe(r);
              const occupe = enCours.has(String(r.id));
              // La photo de la recette (même champ image_url que dans l'onglet Recettes)
              const photo = (r as RecipeSummary & { image_url?: string | null }).image_url;
              return (
                <View key={String(r.id)} style={[styles.recette, ajoutee && styles.recetteAjoutee]}>
                  {photo ? (
                    <Image source={{ uri: photo }} style={styles.photo} />
                  ) : (
                    <View style={[styles.photo, styles.photoVide]}>
                      <Ionicons name="restaurant-outline" size={18} color={recipeColors.green} />
                    </View>
                  )}
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.recetteNom} numberOfLines={1} maxFontSizeMultiplier={1.2}>{r.name}</Text>
                    <Text style={recipeStyles.note} maxFontSizeMultiplier={1.2}>{r.total_time_minutes} min · {r.servings} portions</Text>
                  </View>
                  <BoutonAjout ajoute={ajoutee} occupe={occupe} onPress={() => void basculer(r)}
                    label={`${ajoutee ? "Retirer" : "Ajouter"} ${r.name} ${AU_MOMENT[meal]}`} />
                </View>
              );
            })}

          </ScrollView>

          {/* ---- EN BAS : portions + ce qui a été ajouté + Terminé ---- */}
          <View style={styles.bas}>
            <View style={styles.portions}>
              <Pressable onPress={() => setPortions(Math.max(1, portions - 1))} style={styles.rond} accessibilityLabel="Une portion de moins">
                <Text style={styles.rondTexte}>−</Text>
              </Pressable>
              <Text style={styles.portionsNb} maxFontSizeMultiplier={1.2} accessibilityLabel={`${portions} portions`}>{portions} p.</Text>
              <Pressable onPress={() => setPortions(Math.min(20, portions + 1))} style={styles.rond} accessibilityLabel="Une portion de plus">
                <Text style={styles.rondTexte}>+</Text>
              </Pressable>
            </View>
            <Text style={[recipeStyles.note, { flex: 1, textAlign: "right" }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {ajoutes > 0 ? `${ajoutes} plat${ajoutes > 1 ? "s" : ""} ajouté${ajoutes > 1 ? "s" : ""}` : ""}
            </Text>
            <RecipeButton title={ajoutes > 0 ? "Terminé" : "Fermer"} variant={ajoutes > 0 ? "primary" : "neutral"}
              onPress={onClose} style={{ paddingHorizontal: 20 }} />
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// « ① QUEL REPAS ? » / « ② AJOUTE DES PLATS AU SOUPER » (le moment dans sa couleur)
function Etape({ numero, texte, moment, couleur }: { numero: number; texte: string; moment?: string; couleur?: string }) {
  return (
    <View style={styles.etape} accessibilityRole="header">
      <View style={styles.etapeRond}><Text style={styles.etapeNumero} maxFontSizeMultiplier={1.2}>{numero}</Text></View>
      <Text style={styles.etapeTexte} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {texte}{moment ? " " : ""}{moment ? <Text style={{ color: couleur }}>{moment}</Text> : null}
      </Text>
    </View>
  );
}

// Le + (ajouter) ou le ✓ (déjà ajouté : toucher = retirer)
function BoutonAjout({ ajoute, occupe, onPress, label }: { ajoute: boolean; occupe: boolean; onPress: () => void; label: string }) {
  return (
    <Pressable onPress={onPress} disabled={occupe} hitSlop={6} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.bouton, ajoute && styles.boutonAjoute]}>
      {occupe ? <ActivityIndicator size="small" color={ajoute ? recipeColors.green : "white"} />
        : <Ionicons name={ajoute ? "checkmark" : "add"} size={20} color={ajoute ? recipeColors.green : "white"} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.4)" },
  panneau: { maxHeight: "92%", backgroundColor: recipeColors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10 },
  poignee: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: recipeColors.border, marginBottom: 10 },
  haut: { paddingHorizontal: 18, gap: 8, paddingBottom: 8 },
  ligneTitre: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 10 },
  titre: { fontFamily: "DMSans_700Bold", fontSize: 20, lineHeight: 26, color: recipeColors.ink, flexShrink: 1 },

  etape: { flexDirection: "row", alignItems: "center", gap: 6 },
  etapeRond: { width: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: recipeColors.green },
  etapeNumero: { fontFamily: "DMSans_700Bold", fontSize: 11, lineHeight: 14, color: "white" },
  etapeTexte: { flexShrink: 1, fontFamily: "DMSans_700Bold", fontSize: 11.5, lineHeight: 15, letterSpacing: 0.3, color: recipeColors.muted },

  moments: { flexDirection: "row", gap: 6 },
  moment: { flex: 1, alignItems: "center", justifyContent: "center", gap: 1, minHeight: 46, paddingHorizontal: 3, paddingVertical: 5,
    borderRadius: 12, borderWidth: 1, borderColor: recipeColors.border, backgroundColor: "white" },
  momentChoisi: { backgroundColor: recipeColors.green, borderColor: recipeColors.green },
  momentLigne: { flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "100%" },
  point: { width: 7, height: 7, borderRadius: 4 },
  momentTexte: { fontFamily: "DMSans_700Bold", fontSize: 12.5, lineHeight: 16, color: recipeColors.ink, flexShrink: 1 },
  momentNombre: { fontFamily: "DMSans_500Medium", fontSize: 10.5, lineHeight: 13, color: recipeColors.muted },

  // La bande grise entre la partie 1 et la partie 2
  separation: { height: 8, backgroundColor: "#eef2ea", borderTopWidth: 1, borderBottomWidth: 1, borderColor: recipeColors.border, marginTop: 4, marginBottom: 10 },

  filtres: { flexDirection: "row", gap: 6 },
  filtre: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: recipeColors.light },
  filtreChoisi: { backgroundColor: recipeColors.green },
  filtreTexte: { fontFamily: "DMSans_500Medium", fontSize: 12.5, lineHeight: 16, color: recipeColors.green },

  portions: { flexDirection: "row", alignItems: "center", gap: 6 },
  rond: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: recipeColors.border, backgroundColor: "white", alignItems: "center", justifyContent: "center" },
  rondTexte: { fontFamily: "DMSans_700Bold", fontSize: 17, lineHeight: 20, color: recipeColors.green },
  portionsNb: { fontFamily: "DMSans_700Bold", fontSize: 13, lineHeight: 17, minWidth: 30, textAlign: "center", color: recipeColors.ink },

  champ: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 42, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: recipeColors.border, backgroundColor: "white" },
  champTexte: { flex: 1, fontFamily: "DMSans_400Regular", fontSize: 15, color: recipeColors.ink, paddingVertical: 8 },

  // flexShrink : la liste prend la place qui reste et défile ; le haut et le bas ne bougent pas
  milieu: { flexShrink: 1, paddingHorizontal: 18 },
  recette: { flexDirection: "row", alignItems: "center", gap: 12, padding: 7, borderRadius: 12, backgroundColor: "white", borderWidth: 2, borderColor: "white" },
  recetteAjoutee: { borderColor: "#cfe6d6" },
  photo: { width: 46, height: 46, borderRadius: 10 },
  photoVide: { alignItems: "center", justifyContent: "center", backgroundColor: recipeColors.light },
  recetteNom: { fontFamily: "DMSans_700Bold", fontSize: 15, lineHeight: 20, color: recipeColors.ink },
  bouton: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: recipeColors.green },
  boutonAjoute: { backgroundColor: recipeColors.light, borderWidth: 1.5, borderColor: recipeColors.green },

  bas: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 14, borderTopWidth: 1, borderTopColor: recipeColors.border, backgroundColor: "white" },
  erreur: { fontFamily: "DMSans_500Medium", fontSize: 13, lineHeight: 18, color: "#b3261e" },
});