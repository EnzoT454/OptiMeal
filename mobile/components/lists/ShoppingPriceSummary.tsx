import { Text, View } from 'react-native';
import type { ShoppingListRead } from '../../types/shoppingLists';
import { shoppingBudget, shoppingPriceStyle } from '../../services/shoppingPresentation';
import { recipeColors as c, recipeStyles as s } from '../recipes';

export default function ShoppingPriceSummary({ list, compact = false }: { list: ShoppingListRead; compact?: boolean }) {
  const budget = shoppingBudget(list);
  const unknownOnly = list.kind === 'products' && list.totals.unpriced_item_count > 0;
  if (!budget && !unknownOnly && !compact) return null;
  return <View style={compact ? { flex: 1.4, minWidth: 0, alignItems: 'center' } : { alignSelf: 'stretch', alignItems: 'center', paddingTop: 4 }}>
    <View style={{ alignItems: 'center', gap: 4 }}>
      <Text accessibilityLabel={budget ? `${budget.label} : ${budget.amount} dollars canadiens` : 'Prix indisponible'} style={[s.title, { flex: 0, textAlign: 'center' }, compact && { fontSize: 20, lineHeight: 26 }, shoppingPriceStyle(list, c.ink)]}>{budget?.text ?? '- $'}</Text>
    </View>

  </View>;
}
