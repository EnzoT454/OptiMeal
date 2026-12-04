import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { MealType } from "../types/api";
import { MEALS, MEAL_COLORS, MEAL_LABELS, addDays, fromISODate, mondayOf, toISODate } from "./planning";
import { recipeColors } from "./recipes";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet",
  "août", "septembre", "octobre", "novembre", "décembre"];
const LETTRES = ["L", "M", "M", "J", "V", "S", "D"]; // la semaine commence le lundi

// Les semaines (lundi → dimanche) qui couvrent un mois : 4 à 6 lignes de 7 jours
export function semainesDuMois(mois: Date): Date[][] {
  const premier = new Date(mois.getFullYear(), mois.getMonth(), 1);
  const dernier = new Date(mois.getFullYear(), mois.getMonth() + 1, 0);
  const semaines: Date[][] = [];
  for (let lundi = mondayOf(premier); lundi <= dernier; lundi = addDays(lundi, 7)) {
    semaines.push(Array.from({ length: 7 }, (_, i) => addDays(lundi, i)));
  }
  return semaines;
}

// =====================================================================
// Deux façons d'afficher (bouton ⌄ / ⌃ au milieu) :
//   fermé (par défaut) : ‹ 30 nov. – 6 déc. ⌄ ›  + une seule ligne de 7 jours (la semaine choisie)
//                        les flèches changent de SEMAINE
//   ouvert             : ‹ Décembre 2026 ⌃ ›    + tout le mois + la légende
//                        les flèches changent de MOIS
// =====================================================================
type Props = {
  mois: Date;                              // n'importe quel jour du mois affiché
  choisi: string;                          // le lundi de la semaine affichée ("2026-11-02")
  points: Record<string, MealType[]>;      // "2026-11-03" → ["dejeuner", "souper"]
  ouvert: boolean;                         // mois visible ou replié (semaine seulement)
  onBasculer: () => void;
  onMois: (decalage: number) => void;      // -1 = mois précédent, +1 = suivant
  onSemaine: (decalage: number) => void;   // -1 = semaine précédente, +1 = suivante (vue fermée)
  onJour: (jour: Date) => void;
  titreSemaine: string;                    // « 30 nov. – 6 déc. » (vue fermée)
  sousTitre: string;                       // « Cette semaine · 6 repas » (vue fermée)
  estAujourdhui: boolean;                  // la semaine affichée est celle d'aujourd'hui ?
  onAujourdhui: () => void;
  selection?: { start_date: string; end_date: string | null };
};

export default function MonthGrid({ mois, choisi, points, ouvert, onBasculer, onMois, onSemaine, onJour,
  titreSemaine, sousTitre, estAujourdhui: surAujourdhui, onAujourdhui, selection }: Props) {
  const aujourdhui = toISODate(new Date());
  const lundiChoisi = fromISODate(choisi);
  const semaineChoisie = Array.from({ length: 7 }, (_, i) => addDays(lundiChoisi, i));

  // Une case : le chiffre (rond vert si aujourd'hui) + un point par repas planifié
  function caseJour(jour: Date, grise: boolean) {
    const iso = toISODate(jour);
    const estAujourdhui = iso === aujourdhui;
    const endpoint = !!selection && (iso === selection.start_date || iso === selection.end_date);
    const inRange = !!selection && iso >= selection.start_date && iso <= (selection.end_date ?? selection.start_date);
    const repas = MEALS.filter((m) => points[iso]?.includes(m));
    return (
      <Pressable key={iso} onPress={() => onJour(jour)} style={[styles.case, inRange && { backgroundColor: recipeColors.light }]} accessibilityRole="button" accessibilityState={{ selected: inRange }} accessibilityLabel={`${selection ? "Choisir le" : "Aller au"} ${jour.toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" })}${repas.length ? `, ${repas.map(m => MEAL_LABELS[m]).join(", ")}` : ""}`}>
        <View style={[styles.rond, (endpoint || (!selection && estAujourdhui)) && styles.rondAujourdhui]}>
          <Text style={[styles.chiffre, grise && styles.horsMois, (endpoint || (!selection && estAujourdhui)) && { color: "white" }]} maxFontSizeMultiplier={1.2}>
            {jour.getDate()}
          </Text>
        </View>
        <View style={styles.points}>
          {repas.map((m) => <View key={m} style={[styles.point, { backgroundColor: MEAL_COLORS[m].dot }]} />)}
        </View>
      </Pressable>
    );
  }

  const precedent = () => (ouvert ? onMois(-1) : onSemaine(-1));
  const suivant = () => (ouvert ? onMois(1) : onSemaine(1));

  return (
    <View style={styles.carte}>
      {/* ---- ‹ titre ⌄ › + aujourd'hui ---- */}
      <View style={styles.entete}>
        <Pressable onPress={precedent} hitSlop={12} style={styles.fleche} accessibilityLabel={ouvert ? "Mois précédent" : "Semaine précédente"}>
          <Ionicons name="chevron-back" size={18} color={recipeColors.green} />
        </Pressable>
        <Pressable disabled={!!selection} onPress={onBasculer} style={styles.titreZone} accessibilityLabel={ouvert ? "Replier le mois" : "Afficher tout le mois"}>
          <View style={{ alignItems: "center" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={[styles.titre, ouvert && { textTransform: "capitalize" }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {ouvert ? `${MOIS[mois.getMonth()]} ${mois.getFullYear()}` : titreSemaine}
              </Text>
              {!selection && <Ionicons name={ouvert ? "chevron-up" : "chevron-down"} size={16} color={recipeColors.ink} />}
            </View>
            {!ouvert && <Text style={styles.sousTitre} numberOfLines={1} maxFontSizeMultiplier={1.2}>{sousTitre}</Text>}
          </View>
        </Pressable>
        <Pressable onPress={suivant} hitSlop={12} style={styles.fleche} accessibilityLabel={ouvert ? "Mois suivant" : "Semaine suivante"}>
          <Ionicons name="chevron-forward" size={18} color={recipeColors.green} />
        </Pressable>
        {/* Bouton « aujourd'hui » : toujours au même endroit, vert plein quand on est déjà sur aujourd'hui */}
        <Pressable onPress={onAujourdhui} hitSlop={8} accessibilityLabel="Revenir à aujourd'hui"
          style={[styles.fleche, surAujourdhui && { backgroundColor: recipeColors.green }]}>
          <Ionicons name="today-outline" size={17} color={surAujourdhui ? "white" : recipeColors.green} />
        </Pressable>
      </View>

      <View style={styles.ligne}>
        {LETTRES.map((l, i) => <Text key={i} style={styles.lettre} maxFontSizeMultiplier={1.2}>{l}</Text>)}
      </View>

      {ouvert ? (
        <>
          {semainesDuMois(mois).map((semaine) => (
            // La semaine affichée en dessous est surlignée
            <View key={toISODate(semaine[0])} style={[styles.ligne, !selection && toISODate(semaine[0]) === choisi && styles.ligneChoisie]}>
              {semaine.map((jour) => caseJour(jour, jour.getMonth() !== mois.getMonth()))}
            </View>
          ))}

          {/* Légende, seulement quand le mois est ouvert */}
          <View style={styles.legende}>
            {MEALS.map((m) => (
              <View key={m} style={styles.legendeItem}>
                <View style={[styles.point, { backgroundColor: MEAL_COLORS[m].dot }]} />
                <Text style={styles.legendeTexte} maxFontSizeMultiplier={1.2}>{MEAL_LABELS[m]}</Text>
              </View>
            ))}
          </View>
        </>
      ) : (
        // Vue fermée : seulement la semaine choisie
        <View style={styles.ligne}>{semaineChoisie.map((jour) => caseJour(jour, false))}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  carte: { backgroundColor: "white", borderRadius: 16, padding: 10, gap: 2 },
  entete: { flexDirection: "row", alignItems: "center", gap: 8 },
  fleche: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: recipeColors.light },
  titreZone: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 2 },
  titre: { fontFamily: "DMSans_700Bold", fontSize: 16, lineHeight: 21, color: recipeColors.ink },
  sousTitre: { fontFamily: "DMSans_400Regular", fontSize: 12, lineHeight: 16, color: recipeColors.muted },
  ligne: { flexDirection: "row" },
  lettre: { flex: 1, textAlign: "center", fontFamily: "DMSans_500Medium", fontSize: 12, lineHeight: 16, color: recipeColors.muted, marginTop: 8 },
  case: { flex: 1, alignItems: "center", paddingVertical: 2 },
  rond: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  ligneChoisie: { backgroundColor: recipeColors.light, borderRadius: 10 },
  rondAujourdhui: { backgroundColor: recipeColors.green },
  chiffre: { fontFamily: "DMSans_500Medium", fontSize: 13, lineHeight: 17, color: recipeColors.ink },
  horsMois: { color: recipeColors.border },
  points: { flexDirection: "row", gap: 3, height: 7, marginTop: 2 },
  point: { width: 7, height: 7, borderRadius: 3.5 },
  legende: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 12, marginTop: 8 },
  legendeItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  legendeTexte: { fontFamily: "DMSans_500Medium", fontSize: 12, lineHeight: 16, color: recipeColors.muted },
});