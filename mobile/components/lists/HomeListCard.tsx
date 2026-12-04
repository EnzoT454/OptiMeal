import { Platform, Pressable, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ShoppingListRead } from '../../types/shoppingLists';
import { shoppingBudget, shoppingListKind, shoppingStoreCount, shoppingColors, shoppingPriceStyle } from '../../services/shoppingPresentation';
import { recipeColors as c, recipeStyles as s } from '../recipes';

// Ajustements pour Android seulement : sur iOS, toutes les valeurs restent celles d'origine.
// Sur Android, la taille de police du téléphone agrandit souvent le texte : on la limite
// et on resserre un peu la carte.
const ANDROID = Platform.OS === 'android';
const TEXTE_MAX = ANDROID ? 1.1 : undefined;          // undefined = comportement normal (iOS inchangé)
// Sur Android, la carte prend le même style que les autres cartes de l'Accueil
// (repas, promos) : coins 16, ombre légère au lieu d'une bordure.
const CARTE = ANDROID
  ? { minHeight: 0, padding: 12, gap: 8, borderRadius: 16, borderWidth: 0,
      shadowColor: '#1a2e22', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 }
  : { minHeight: 172, padding: 16, gap: 14, borderRadius: 18, borderWidth: 1 };   // valeurs d'origine
const TITRE_ANDROID = ANDROID ? { fontSize: 15, lineHeight: 20 } : null;
const PRIX_ANDROID = ANDROID ? { fontSize: 18, lineHeight: 23 } : null;
const ICONE = ANDROID ? 36 : 40;

export default function HomeListCard({ list, width, onPress }: { list: ShoppingListRead; width: number; onPress: () => void }) {
  const product = shoppingListKind(list) === 'products';
  const budget = product ? shoppingBudget(list) : null;
  const accent = product ? shoppingColors.products : shoppingColors.articles;
  const incomplete = product && !list.totals.estimate_complete;
  const unknown = list.totals.unpriced_item_count;
  const unknownLabel = unknown > 0 ? `${unknown} sans prix` : 'Prix incomplets';
  const count = list.totals.remaining_item_count;
  const stores = shoppingStoreCount(list);
  return <Pressable accessibilityRole="button"
    accessibilityLabel={`${list.name}. ${count} ${product ? 'produits' : 'items'} à acheter.${product ? ` ${stores} magasins.${incomplete ? ` ${unknownLabel}.` : ''} ${budget ? `${budget.label}, ${budget.amount} dollars canadiens.` : 'Prix inconnus.'}` : 'Sans prix.'}`}
    onPress={onPress} style={({ pressed }) => ({ width, ...CARTE, backgroundColor: 'white', borderColor: c.border, opacity: pressed ? 0.7 : 1 })}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: ICONE, height: ICONE, borderRadius: ICONE / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: product ? shoppingColors.productsBackground : shoppingColors.articlesBackground }}>
        <MaterialCommunityIcons name={product ? 'cart-outline' : 'format-list-bulleted'} size={ANDROID ? 20 : 24} color={accent} accessible={false} />
      </View>
      <Text style={[s.sectionTitle, { flex: 1 }, TITRE_ANDROID]} numberOfLines={ANDROID ? 2 : undefined} maxFontSizeMultiplier={TEXTE_MAX}>{list.name}</Text>
      {/* Sur Android, on cache la punaise pour laisser la place au titre (toutes les listes de l'Accueil sont épinglées) */}
      {!ANDROID && <MaterialCommunityIcons name="pin" size={16} color={c.muted} accessible={false} />}
    </View>
    {ANDROID ? (
      // Android : produits et magasins sur une seule ligne
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <MaterialCommunityIcons name="cart-arrow-down" size={16} color={accent} accessible={false} />
          <Text style={[s.note, { flex: 1 }]} numberOfLines={1} maxFontSizeMultiplier={TEXTE_MAX}>
            {count} {product ? 'produits' : 'items'}{product ? ` · ${stores} magasin${stores > 1 ? 's' : ''}` : ''}
          </Text>
        </View>
        {incomplete && <View accessible accessibilityLabel={unknownLabel} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <MaterialCommunityIcons name="help-circle-outline" size={16} color={shoppingColors.incomplete} accessible={false} />
          <Text style={[s.note, { flex: 1, color: shoppingColors.incomplete }]} numberOfLines={1} maxFontSizeMultiplier={TEXTE_MAX}>{unknownLabel}</Text>
        </View>}
      </View>
    ) : (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <MaterialCommunityIcons name="cart-arrow-down" size={18} color={accent} accessible={false} />
        <Text style={[s.note, { flex: 1 }]} maxFontSizeMultiplier={TEXTE_MAX}>{count} {product ? 'produits' : 'items'} à acheter</Text>
      </View>
      {product && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <MaterialCommunityIcons name="store-outline" size={18} color={accent} accessible={false} />
        <Text style={[s.note, { flex: 1 }]} maxFontSizeMultiplier={TEXTE_MAX}>{stores} magasin{stores > 1 ? 's' : ''}</Text>
      </View>}
      {incomplete && <View accessible accessibilityLabel={unknownLabel} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <MaterialCommunityIcons name="help-circle-outline" size={18} color={shoppingColors.incomplete} accessible={false} />
        <Text style={[s.note, { flex: 1, color: shoppingColors.incomplete }]} maxFontSizeMultiplier={TEXTE_MAX}>{unknownLabel}</Text>
      </View>}
    </View>
    )}
    <View style={{ marginTop: 'auto', gap: 3 }}>
      {product ? <Text style={[s.sectionTitle, shoppingPriceStyle(list, accent), PRIX_ANDROID]} maxFontSizeMultiplier={TEXTE_MAX}>{budget?.text ?? '- $'}</Text>
        : <Text style={s.note} maxFontSizeMultiplier={TEXTE_MAX}>Liste items</Text>}
    </View>
  </Pressable>;
}