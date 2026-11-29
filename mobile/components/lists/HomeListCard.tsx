import { Pressable, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ShoppingListRead } from '../../types/shoppingLists';
import { shoppingBudget, shoppingListKind, shoppingStoreCount } from '../../services/shoppingPresentation';
import { recipeColors as c, recipeStyles as s } from '../recipes';

export default function HomeListCard({ list, width, onPress }: { list: ShoppingListRead; width: number; onPress: () => void }) {
  const product = shoppingListKind(list) === 'products';
  const budget = product ? shoppingBudget(list) : null;
  const count = list.totals.remaining_item_count;
  const stores = shoppingStoreCount(list);
  return <Pressable accessibilityRole="button"
    accessibilityLabel={`${list.name}. ${count} ${product ? 'produits' : 'items'} à acheter.${product ? ` ${stores} magasins. ${budget ? `${budget.label}, ${budget.amount} dollars canadiens.` : 'Prix inconnus.'}` : 'Sans prix.'}`}
    onPress={onPress} style={({ pressed }) => ({ width, minHeight: 172, padding: 16, gap: 14, backgroundColor: 'white', borderRadius: 18,
      borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.7 : 1 })}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.light }}>
        <MaterialCommunityIcons name={product ? 'cart-outline' : 'format-list-bulleted'} size={24} color={c.green} accessible={false} />
      </View>
      <Text style={[s.sectionTitle, { flex: 1 }]}>{list.name}</Text>
      <MaterialCommunityIcons name="pin" size={16} color={c.muted} accessible={false} />
    </View>
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <MaterialCommunityIcons name="cart-arrow-down" size={18} color={c.green} accessible={false} />
        <Text style={[s.note, { flex: 1 }]}>{count} {product ? 'produits' : 'items'} à acheter</Text>
      </View>
      {product && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <MaterialCommunityIcons name="store-outline" size={18} color={c.green} accessible={false} />
        <Text style={[s.note, { flex: 1 }]}>{stores} magasin{stores > 1 ? 's' : ''}</Text>
      </View>}
    </View>
    <View style={{ marginTop: 'auto', gap: 3 }}>
      {product ? <Text style={[s.sectionTitle, { color: c.green }]}>{budget?.text ?? '- $'}</Text>
        : <Text style={s.note}>Liste items</Text>}
    </View>
  </Pressable>;
}
