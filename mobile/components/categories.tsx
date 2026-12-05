import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { recipeColors } from './recipes';

// Catégories affichées : les anciens identifiants 5 et 6 sont regroupés sous 5.
// name  : le nom complet (titre de la section, lecteur d'écran)
// titre : le titre de la section quand la catégorie est choisie (tient sur une ligne)
// court : le mot sous l'image, sur une seule ligne
// emoji : l'image en couleur dans le rond (essai ; plus tard, on pourra la remplacer par une image PNG)
// icon  : l'ancienne icône verte, gardée au cas où un autre écran l'utilise
export const CATEGORIES = [
  { id: 1, name: 'Légumes', titre: 'Légumes', court: 'Légumes', emoji: '🥕', icon: 'carrot' },
  { id: 2, name: 'Fruits', titre: 'Fruits', court: 'Fruits', emoji: '🍎', icon: 'food-apple' },
  { id: 3, name: 'Viandes', titre: 'Viandes', court: 'Viandes', emoji: '🍗', icon: 'food-drumstick' },
  { id: 4, name: 'Poissons', titre: 'Poissons', court: 'Poissons', emoji: '🐟', icon: 'fish' },
  { id: 5, name: 'Produits laitiers et œufs', titre: 'Laitiers et œufs', court: 'Laitiers', emoji: '🧀', icon: 'cheese' },
  { id: 7, name: 'Épicerie', titre: 'Épicerie', court: 'Épicerie', emoji: '🧺', icon: 'basket' },
  { id: 8, name: 'Boulangerie', titre: 'Boulangerie', court: 'Boulangerie', emoji: '🍞', icon: 'bread-slice' },
] as const;

const MARGE = 20;          // marge de l'écran (la rangée déborde jusqu'au bord)
const ESPACE = 4;          // espace entre deux catégories
const VISIBLES = 5.5;      // 5 catégories entières + la moitié de la 6e : on voit qu'on peut défiler

// Rangée d'icônes rondes qui défile horizontalement. Toucher une catégorie la sélectionne, retoucher l'enlève.
// counts : nombre de promos par catégorie ; une catégorie vide est grisée.
export function CategoryRow({ selected, counts, onChange }: {
  selected: number | null; counts: Record<number, number>; onChange: (id: number | null) => void;
}) {
  const { width } = useWindowDimensions();
  // Largeur d'une catégorie calculée selon l'écran, pour que la coupure tombe au milieu d'un cercle
  const largeur = Math.floor((width - MARGE - ESPACE * Math.floor(VISIBLES)) / VISIBLES);

  return <ScrollView horizontal showsHorizontalScrollIndicator={false}
    style={styles.scroll} contentContainerStyle={styles.row}>
    {CATEGORIES.map(c => {
      const active = selected === c.id;
      const empty = !counts[c.id];
      return <Pressable key={c.id} accessibilityRole="button" accessibilityState={{ selected: active }}
        accessibilityLabel={`${c.name}, ${counts[c.id] ?? 0} promo${(counts[c.id] ?? 0) > 1 ? 's' : ''}`}
        onPress={() => onChange(active ? null : c.id)} style={[styles.item, { width: largeur }, empty && !active && styles.empty]}>
        <View style={[styles.circle, active && styles.circleActive]}>
          {/* L'émoji est une image : le lecteur d'écran lit déjà le nom de la catégorie */}
          <Text style={styles.emoji} maxFontSizeMultiplier={1} accessible={false}>{c.emoji}</Text>
        </View>
        <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1} adjustsFontSizeToFit
          minimumFontScale={0.85} maxFontSizeMultiplier={1.2}>
          {c.court}
        </Text>
      </Pressable>;
    })}
  </ScrollView>;
}

const styles = StyleSheet.create({
  // Déborde jusqu'aux bords de l'écran pour bien montrer qu'on peut faire défiler.
  scroll: { marginHorizontal: -MARGE },
  row: { paddingHorizontal: MARGE, gap: ESPACE },
  item: { alignItems: 'center', gap: 4 },
  // Catégorie sans promo : un peu effacée, mais encore lisible (avant : 0.4, on aurait dit un bouton désactivé)
  empty: { opacity: 0.55 },
  // Plus petit qu'avant (60 → 48) : les promos commencent plus haut sur l'écran
  // Rond blanc avec un fin contour : il ressort sur le fond vert-gris de Promos
  circle: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'white',
    borderWidth: 1, borderColor: recipeColors.border },
  // Catégorie choisie : contour vert épais (un fond vert plein cacherait les couleurs de l'image)
  circleActive: { backgroundColor: 'white', borderWidth: 2.5, borderColor: recipeColors.green },
  // includeFontPadding : sur Android, sans ça l'émoji n'est pas bien centré verticalement
  emoji: { fontSize: 24, lineHeight: 30, textAlign: 'center', includeFontPadding: false },
  label: { fontFamily: 'DMSans_500Medium', fontSize: 11.5, lineHeight: 15, color: recipeColors.ink, textAlign: 'center' },
  labelActive: { fontFamily: 'DMSans_700Bold', color: recipeColors.green },
});