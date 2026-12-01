import { useEffect, useState } from "react";
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../services/api";
import type { MealPlanEntry, MealType, Page, RecipeSummary } from "../types/api";
import { MEALS, MEAL_LABELS } from "./planning";
import { RecipeButton, recipeColors, recipeStyles } from "./recipes";

type Mode = "recette" | "favoris" | "texte";
const MODE_LABELS: Record<Mode, string> = { recette: "Recettes", favoris: "Favoris", texte: "Note" };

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
// « Ajouter au souper » — fenêtre compacte :
//   EN HAUT : titre + date, les 4 moments (avec le nombre de plats), Recettes|Favoris|Note + portions, recherche
//   AU MILIEU : les recettes ; chacune a un bouton + (ajoute tout de suite) ou ✓ (déjà ajoutée : touche = retirer)
//   EN BAS : « 2 plats ajoutés » + Terminé
// La fenêtre reste ouverte : on peut ajouter plusieurs plats au même moment, ou changer de moment.
// =====================================================================
export default function AddMealSheet({ jour, repasDuJour, onClose, onAdd, onRemove }: Props) {
  const [meal, setMeal] = useState<MealType>("souper");
  const [mode, setMode] = useState<Mode>("recette");
  const [texte, setTexte] = useState("");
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
      setTexte("");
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
    if (jour === null || mode === "texte") return;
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

  async function ajouterNote() {
    const propre = texte.trim();
    if (propre === "") { setErreur("Écris le nom du repas."); return; }
    setErreur(null);
    if (await onAdd(meal, null, propre, portions)) { setAjoutes((n) => n + 1); setTexte(""); }
    else setErreur("Impossible d'ajouter cette note.");
  }

  return (
    <Modal visible={jour !== null} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.fond} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Fermer" />

        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.panneau}>
          <View style={styles.poignee} />

          {/* ---- EN HAUT ---- */}
          <View style={styles.haut}>
            {/* Titre qui dit OÙ on ajoute + la date */}
            <View style={styles.ligneTitre}>
              <Text style={styles.titre} maxFontSizeMultiplier={1.2}>Ajouter {AU_MOMENT[meal]}</Text>
              {jour && <Text style={recipeStyles.note} maxFontSizeMultiplier={1.2}>{dateCourte(jour)}</Text>}
            </View>

            {/* Les 4 moments, avec le nombre de plats déjà prévus */}
            <View style={styles.moments}>
              {MEALS.map((m) => {
                const choisi = meal === m;
                const n = nbPlats(m);
                return (
                  <Pressable key={m} onPress={() => setMeal(m)} accessibilityRole="button" accessibilityState={{ selected: choisi }}
                    accessibilityLabel={`${MEAL_LABELS[m]}${n ? `, ${n} plat${n > 1 ? "s" : ""}` : ""}`}
                    style={[styles.moment, choisi && styles.momentChoisi]}>
                    <Text style={[styles.momentTexte, choisi && { color: "white" }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{MEAL_LABELS[m]}</Text>
                    {n > 0 && <View style={[styles.nombre, choisi && styles.nombreChoisi]}>
                      <Text style={[styles.nombreTexte, choisi && { color: recipeColors.green }]} maxFontSizeMultiplier={1.2}>{n}</Text>
                    </View>}
                  </Pressable>
                );
              })}
            </View>

            {/* Recettes | Favoris | Note  +  portions */}
            <View style={styles.ligneMode}>
              <View style={styles.segment}>
                {(["recette", "favoris", "texte"] as Mode[]).map((m) => (
                  <Pressable key={m} onPress={() => { setMode(m); setErreur(null); }} accessibilityRole="tab"
                    accessibilityState={{ selected: mode === m }} style={[styles.segmentOption, mode === m && styles.segmentChoisi]}>
                    <Text style={[styles.segmentTexte, mode === m && { color: recipeColors.ink, fontFamily: "DMSans_700Bold" }]}
                      numberOfLines={1} maxFontSizeMultiplier={1.2}>{MODE_LABELS[m]}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.portions}>
                <Pressable onPress={() => setPortions(Math.max(1, portions - 1))} style={styles.rond} accessibilityLabel="Une portion de moins">
                  <Text style={styles.rondTexte}>−</Text>
                </Pressable>
                <Text style={styles.portionsNb} maxFontSizeMultiplier={1.2} accessibilityLabel={`${portions} portions`}>{portions} p.</Text>
                <Pressable onPress={() => setPortions(Math.min(20, portions + 1))} style={styles.rond} accessibilityLabel="Une portion de plus">
                  <Text style={styles.rondTexte}>+</Text>
                </Pressable>
              </View>
            </View>

            {/* Recherche (ou la note) */}
            {mode !== "texte" ? (
              <View style={styles.champ}>
                <Ionicons name="search" size={18} color={recipeColors.muted} />
                <TextInput value={recherche} onChangeText={setRecherche} placeholder="Poulet, pâtes, soupe…"
                  placeholderTextColor={recipeColors.muted} style={styles.champTexte} accessibilityLabel="Rechercher une recette"
                  returnKeyType="search" autoCorrect={false} maxFontSizeMultiplier={1.2} />
                {recherche.length > 0 && <Pressable onPress={() => setRecherche("")} hitSlop={10} accessibilityLabel="Effacer la recherche">
                  <Ionicons name="close-circle" size={18} color={recipeColors.muted} />
                </Pressable>}
              </View>
            ) : (
              <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                <View style={[styles.champ, { flex: 1 }]}>
                  <TextInput value={texte} onChangeText={(t) => { setTexte(t); setErreur(null); }} placeholder="Resto, pizza commandée…"
                    placeholderTextColor={recipeColors.muted} style={styles.champTexte} accessibilityLabel="Note"
                    returnKeyType="done" onSubmitEditing={() => void ajouterNote()} maxFontSizeMultiplier={1.2} />
                </View>
                <RecipeButton title="Ajouter" onPress={() => void ajouterNote()} disabled={texte.trim() === ""}
                  style={[{ paddingHorizontal: 16 }, texte.trim() === "" && { opacity: 0.5 }]} />
              </View>
            )}
            {erreur !== null && <Text style={styles.erreur}>{erreur}</Text>}
          </View>

          {/* ---- AU MILIEU : la liste défile ---- */}
          {mode !== "texte" && (
            <ScrollView style={styles.milieu} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
              {chargement && <ActivityIndicator color={recipeColors.green} style={{ marginTop: 8 }} />}
              {erreurRecettes !== null && <Text style={styles.erreur}>{erreurRecettes}</Text>}
              {!chargement && erreurRecettes === null && recettes.length === 0 && (
                <Text style={recipeStyles.body}>
                  {mode === "favoris"
                    ? "Aucun favori. Touche le cœur d'une recette dans l'onglet Recettes."
                    : "Aucune recette trouvée. Ajoute-en dans l'onglet Recettes, ou écris une note."}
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
                    <Pressable onPress={() => void basculer(r)} disabled={occupe} hitSlop={6} accessibilityRole="button"
                      accessibilityLabel={ajoutee ? `Retirer ${r.name} ${AU_MOMENT[meal]}` : `Ajouter ${r.name} ${AU_MOMENT[meal]}`}
                      style={[styles.bouton, ajoutee && styles.boutonAjoute]}>
                      {occupe ? <ActivityIndicator size="small" color={ajoutee ? recipeColors.green : "white"} />
                        : <Ionicons name={ajoutee ? "checkmark" : "add"} size={20} color={ajoutee ? recipeColors.green : "white"} />}
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
          )}

          {/* ---- EN BAS : ce qui a été ajouté + Terminé ---- */}
          <View style={styles.bas}>
            <Text style={[recipeStyles.note, { flex: 1 }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {ajoutes > 0 ? `${ajoutes} plat${ajoutes > 1 ? "s" : ""} ajouté${ajoutes > 1 ? "s" : ""}`
                : mode === "texte" ? "Écris une note puis touche Ajouter" : "Touche + pour ajouter un plat"}
            </Text>
            <RecipeButton title={ajoutes > 0 ? "Terminé" : "Fermer"} variant={ajoutes > 0 ? "primary" : "neutral"}
              onPress={onClose} style={{ paddingHorizontal: 22 }} />
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.4)" },
  panneau: { maxHeight: "92%", backgroundColor: recipeColors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10 },
  poignee: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: recipeColors.border, marginBottom: 10 },
  haut: { paddingHorizontal: 18, gap: 10, paddingBottom: 8 },
  ligneTitre: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 10 },
  titre: { fontFamily: "DMSans_700Bold", fontSize: 20, lineHeight: 26, color: recipeColors.ink, flexShrink: 1 },

  moments: { flexDirection: "row", gap: 6 },
  moment: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, minHeight: 36, paddingHorizontal: 4, borderRadius: 10, backgroundColor: recipeColors.light },
  momentChoisi: { backgroundColor: recipeColors.green },
  momentTexte: { fontFamily: "DMSans_500Medium", fontSize: 12.5, lineHeight: 16, color: recipeColors.green, flexShrink: 1 },
  nombre: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: "center", justifyContent: "center", backgroundColor: "#cfe6d6" },
  nombreChoisi: { backgroundColor: "white" },
  nombreTexte: { fontFamily: "DMSans_700Bold", fontSize: 11, lineHeight: 14, color: recipeColors.green },

  ligneMode: { flexDirection: "row", alignItems: "center", gap: 10 },
  segment: { flex: 1, flexDirection: "row", padding: 3, borderRadius: 10, backgroundColor: recipeColors.light },
  segmentOption: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 6, borderRadius: 8 },
  segmentChoisi: { backgroundColor: "white" },
  segmentTexte: { fontFamily: "DMSans_500Medium", fontSize: 12.5, lineHeight: 16, color: recipeColors.green },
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

  bas: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 14, borderTopWidth: 1, borderTopColor: recipeColors.border, backgroundColor: "white" },
  erreur: { fontFamily: "DMSans_500Medium", fontSize: 13, lineHeight: 18, color: "#b3261e" },
});