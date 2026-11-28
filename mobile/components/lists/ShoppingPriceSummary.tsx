import { Text, View } from 'react-native';
import type { ShoppingListRead } from '../../types/shoppingLists';
import { shoppingBudget } from '../../services/shoppingPresentation';
import { recipeStyles as s } from '../recipes';

export default function ShoppingPriceSummary({ list, compact = false }: { list: ShoppingListRead; compact?: boolean }) {
  const budget = shoppingBudget(list);
  const unknownOnly = list.kind === 'products' && list.totals.unpriced_item_count > 0;
  if (!budget && !unknownOnly && !compact) return null;
  return <View style={compact ? { flex: 1.4, minWidth: 0, alignItems: 'center' } : { alignSelf: 'stretch', alignItems: 'center', paddingTop: 4 }}>
    <View style={{ alignItems: 'center', gap: 4 }}>
      <Text style={[s.note, { textAlign: 'center' }, compact && { fontSize: 11, lineHeight: 15 }]}>{budget?.label ?? 'Sous-total connu'}</Text>
      <Text style={[s.title, { flex: 0, textAlign: 'center' }, compact && { fontSize: 20, lineHeight: 26 }]}>{budget?.amount ?? '-'} $</Text>
    </View>

  </View>;
}
