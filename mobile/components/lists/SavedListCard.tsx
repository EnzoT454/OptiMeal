import ShoppingPriceSummary from './ShoppingPriceSummary';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';
import { shoppingListKind, shoppingStoreCount } from '../../services/shoppingPresentation';
import { Pressable, Text, View } from 'react-native';
import { recipeColors, recipeStyles as s } from '../recipes';
import { dateLabel } from '../../services/shoppingLists';
import type { ShoppingListRead } from '../../types/shoppingLists';

export function SavedListTotals({ list }: { list: ShoppingListRead }) {
  if (shoppingListKind(list) !== 'products') return null;
  const counters: { icon: ComponentProps<typeof MaterialCommunityIcons>['name']; value: number; label: string }[] = [
    { icon: 'cart-arrow-down', value: list.totals.remaining_item_count, label: 'À acheter' },
    { icon: 'store-outline', value: shoppingStoreCount(list), label: 'Magasins' },
  ];
  return <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', gap: 8 }}>
    {counters.map(counter => <View key={counter.label} accessible accessibilityLabel={`${counter.value} ${counter.label.toLocaleLowerCase('fr')}`}
      style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 3 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <MaterialCommunityIcons name={counter.icon} size={19} color={recipeColors.green} accessible={false} />
        <Text style={[s.sectionTitle, { fontSize: 18, lineHeight: 24 }]}>{counter.value}</Text>
      </View>
      <Text style={[s.note, { fontSize: 12, textAlign: 'center' }]}>{counter.label}</Text>
    </View>)}
    <ShoppingPriceSummary list={list} compact />
  </View>;
}
export default function SavedListCard({ list, onOpen }: { list: ShoppingListRead; onOpen: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`Ouvrir ${list.name}`} onPress={onOpen} style={[s.choice, { minHeight: 72, gap: 6 }]}>
    <Text style={s.sectionTitle}>{list.name}</Text>
    {shoppingListKind(list) === 'products' && <Text style={s.note}>{list.status === 'draft' ? 'Brouillon' : list.status === 'active' ? 'En cours' : list.status === 'completed' ? 'Terminée' : 'Archivée'} · {list.totals.item_count} produits</Text>}
    {list.period && <Text style={s.body}>Repas du {dateLabel(list.period.start_date)} au {dateLabel(list.period.end_date)}</Text>}
    <SavedListTotals list={list} />
  </Pressable>;
}
