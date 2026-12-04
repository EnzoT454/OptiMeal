import { Platform, Pressable, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ShoppingListRead } from '../../types/shoppingLists';
import { shoppingBudget, shoppingListKind, shoppingStoreCount, shoppingColors, shoppingPriceStyle } from '../../services/shoppingPresentation';
import { recipeColors, recipeStyles as s } from '../recipes';

// Ajustements pour Android seulement : sur iOS, tout reste comme avant.
// Sur Android, la taille de police du téléphone agrandit le texte : on la limite et on resserre la ligne.
const ANDROID = Platform.OS === 'android';
const TEXTE_MAX = ANDROID ? 1.2 : undefined;                       // undefined = comportement normal (iOS inchangé)
const TITRE_ANDROID = ANDROID ? { fontSize: 16, lineHeight: 21 } : null;
const PRIX_ANDROID = ANDROID ? { fontSize: 17, lineHeight: 22 } : null;
const ICONE = ANDROID ? 36 : 40;

// onLongPress (facultatif) : appui long sur la ligne (ex. montrer les actions Favoris / Épingler / Supprimer)
export default function ListSummaryRow({ list, onPress, onLongPress }: { list: ShoppingListRead; onPress: () => void; onLongPress?: () => void }) {
  const budget = shoppingBudget(list);
  const product = shoppingListKind(list) === 'products';
  const stores = shoppingStoreCount(list);
  const unit = product ? 'produits' : 'items';
  const accent = product ? shoppingColors.products : shoppingColors.articles;
  const status = list.status === 'completed' ? 'Terminée' : list.status === 'archived' ? 'Archivée' : 'En cours';
  return <Pressable accessibilityRole="button"
    accessibilityLabel={`Ouvrir ${list.name}. ${status}. ${list.totals.remaining_item_count} ${unit} à acheter.${product ? ` ${stores} magasins. ${budget ? ` ${budget.label} : ${budget.amount} dollars canadiens.` : ' Prix indisponible.'}` : ''}`}
    onPress={onPress} onLongPress={onLongPress} delayLongPress={350}
    style={{ minHeight: ANDROID ? 64 : 80, paddingVertical: ANDROID ? 10 : 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: recipeColors.border }}>
    <View style={{ width: ICONE, height: ICONE, borderRadius: ICONE / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: product ? shoppingColors.productsBackground : shoppingColors.articlesBackground }}>
      <MaterialCommunityIcons name={product ? 'cart-outline' : 'format-list-bulleted'} size={ANDROID ? 20 : 24} color={accent} accessible={false} />
    </View>
    <View style={{ flex: 1, gap: ANDROID ? 3 : 6 }}>
      <Text style={[s.sectionTitle, TITRE_ANDROID]} numberOfLines={ANDROID ? 2 : undefined} maxFontSizeMultiplier={TEXTE_MAX}>{list.name}</Text>
      {product && (ANDROID ? (
        // Android : « 10 à acheter · 3 magasins » sur une seule ligne
        <View accessible accessibilityLabel={`${list.totals.remaining_item_count} ${unit} restants à acheter, ${stores} magasins`} style={[s.row, { gap: 4 }]}>
          <MaterialCommunityIcons name="cart-arrow-down" size={15} color={accent} accessible={false} />
          <Text style={[s.note, { flexShrink: 1 }]} numberOfLines={1} maxFontSizeMultiplier={TEXTE_MAX}>
            {list.totals.remaining_item_count} à acheter · {stores} magasin{stores > 1 ? 's' : ''}
          </Text>
        </View>
      ) : <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 22, rowGap: 6 }}>
        <View accessible accessibilityLabel={`${list.totals.remaining_item_count} ${unit} restants à acheter`} style={[s.row, { gap: 4 }]}>
          <MaterialCommunityIcons name="cart-arrow-down" size={17} color={accent} accessible={false} />
          <Text style={s.note}>{list.totals.remaining_item_count} à acheter</Text>
        </View>
        <View accessible accessibilityLabel={`${stores} magasins`} style={[s.row, { gap: 4 }]}>
          <MaterialCommunityIcons name="store-outline" size={17} color={accent} accessible={false} />
          <Text style={s.note}>{stores}</Text>
        </View>
      </View>)}
    </View>
    {product && <View style={{ alignItems: 'flex-end', flexShrink: 1, maxWidth: '38%', gap: 3 }}>
      <Text style={[s.sectionTitle, shoppingPriceStyle(list, accent), PRIX_ANDROID]} maxFontSizeMultiplier={TEXTE_MAX}>{budget?.text ?? '- $'}</Text>
    </View>}
  </Pressable>;
}