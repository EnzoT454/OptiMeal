import { productCategoryName } from '../../services/productCategories';
import { useState } from 'react';
import ShoppingListItemRow from './ShoppingListItemRow';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { RecipeButton, recipeColors, recipeStyles as s } from '../recipes';
import { listCommand, listsPath, quantityLabel } from '../../services/shoppingLists';
import type { QueuedAdd } from '../../services/shoppingAddQueue';
import type { ListCommand } from '../../services/shoppingLists';
import type { ShoppingItemRead, ShoppingListRead } from '../../types/shoppingLists';
import ProductPurchase, { productRows } from './ProductPurchase';
import ListArticleSheet from './ListArticleSheet';
import { shoppingListKind } from '../../services/shoppingPresentation';
import { remainingQuantities, storeLabel } from './courseQuantities';

export default function ListCourses({ list, disabled, onCommand, error = '', pendingChanges = [], purchaseDisabled }: {
  list: ShoppingListRead; error?: string; pendingChanges?: QueuedAdd[]; purchaseDisabled?: boolean; disabled: boolean; onCommand: (command: ListCommand) => Promise<boolean>;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [showRemoved, setShowRemoved] = useState(false);
  const [store, setStore] = useState('all');
  const rows = productRows(list).filter(row => row.itemIds.some(id => list.items.some(item => item.id === id && !item.removed)));
  const waiting = pendingChanges.filter(entry => !entry.rejected);
  const path = `${listsPath}/${list.id}`;
  const stores = [...new Set(rows.map(r => r.line.sale.raw_source.retailer))];
  const selectedStore = store === 'all' || stores.some(retailer => retailer === store) ? store : 'all';
  const editable = list.status === 'draft' || list.status === 'active';
  const locked = disabled || !editable;
  const checkLocked = (purchaseDisabled ?? disabled) || !editable;
  const selectedItem = list.items.find(i => i.id === selected && !i.removed);
  function manualRow(item: ShoppingItemRead) {
    const pending = [...waiting].reverse().find(entry => entry.intent.method === 'PUT' && entry.intent.path === `${path}/items/${item.id}/manual-purchase`);
    return <ShoppingListItemRow key={item.id} item={item} list={list} disabled={checkLocked}
      pendingChecked={pending ? (pending.intent.body as { purchased: boolean }).purchased : undefined} onCommand={onCommand} onOpen={() => setSelected(item.id)} />;
  }

  function pendingProductCheck(row: ReturnType<typeof productRows>[number]) {
    const pending = [...waiting].reverse().find(entry => {
      const body = entry.intent.body as { comparison_id?: string; item_id?: string; product_id?: string };
      return entry.intent.method === 'PUT' && entry.intent.path === `${path}/product-purchases`
        && body.comparison_id === row.comparisonId && body.item_id === row.itemIds[0] && body.product_id === row.line.sale.product_id;
    });
    if (!pending) return undefined;
    const units = (pending.intent.body as { purchased_units: number }).purchased_units;
    return row.comparisonId !== list.assignment?.comparison_id ? units > 0 : units >= row.line.sale_units;
  }
  const pendingAdds = waiting.filter(entry => entry.intent.method === 'POST' && entry.intent.path === `${path}/items`);
  const loose = list.items.filter(i => !i.removed && !rows.some(r => r.itemIds.includes(i.id)));
  const categories = [...new Set(loose.map(i => productCategoryName(i.category)))].sort((a, b) => a.localeCompare(b, 'fr'));
  return <View style={{ gap: 16 }}>
    {stores.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ flexDirection: 'row', gap: 8 }}>
      {[{ id: 'all', label: 'Tous les magasins' }, ...stores.map(retailer => ({ id: retailer, label: storeLabel(retailer) }))].map(option =>
        <RecipeButton key={option.id} title={option.label} variant="neutral" onPress={() => setStore(option.id)}
          style={{ flexShrink: 0, backgroundColor: selectedStore === option.id ? recipeColors.green : 'white', borderColor: selectedStore === option.id ? recipeColors.green : recipeColors.border }}
          textStyle={{ color: selectedStore === option.id ? 'white' : recipeColors.ink }} accessibilityState={{ selected: selectedStore === option.id }} />)}
    </ScrollView>}
    {stores.filter(retailer => selectedStore === 'all' || selectedStore === retailer).map(retailer => {
      const storeRows = rows.filter(r => r.line.sale.raw_source.retailer === retailer && (r.purchasedUnits > 0 ||
        (r.comparisonId === list.assignment?.comparison_id && r.itemIds.some(id => list.items.some(i => i.id === id && !i.removed && i.coverage_status !== 'owned')))));
      const grouped = [...new Set(storeRows.map(r => productCategoryName(list.items.find(i => i.id === r.itemIds[0])?.category)))].sort((a, b) => a.localeCompare(b, 'fr'));
      return storeRows.length > 0 && <View key={retailer} style={{ gap: 12 }}>
        <Text accessibilityRole="header" style={s.sectionTitle}>{storeLabel(retailer)}</Text>
        {grouped.map(category => <View key={category} style={{ gap: 8 }}><Text style={s.note}>{category}</Text>
          {storeRows.filter(r => productCategoryName(list.items.find(i => i.id === r.itemIds[0])?.category) === category).map(row =>
            <ProductPurchase key={`${row.comparisonId}:${row.line.sale.product_id}`} list={list} row={row}
              display={row.purchasedUnits >= row.line.sale_units || row.comparisonId !== list.assignment?.comparison_id ? 'purchased' : 'remaining'}
              disabled={checkLocked} pendingChecked={pendingProductCheck(row)} onCommand={onCommand} onOpen={() => setSelected(row.itemIds[0])} />)}
        </View>)}
      </View>;
    })}
    {pendingAdds.map(entry => <View key={entry.intent.key} accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: recipeColors.border }}>
      <ActivityIndicator accessibilityLabel="Ajout en cours" color={recipeColors.green} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={s.body}>{entry.intent.label ?? (entry.intent.body as { name: string }).name}</Text>
        <Text style={s.note}>Ajout en cours…</Text>
      </View>
    </View>)}
    {selectedStore === 'all' && categories.map(category => {
      const items = loose.filter(i => productCategoryName(i.category) === category && i.coverage_status !== 'owned');
      return items.length > 0 && <View key={category} style={{ gap: 8 }}><Text style={s.note}>{list.kind === 'products' ? 'Produits sans prix' : 'Items'} · {category}</Text>{items.map(manualRow)}</View>;
    })}
    {shoppingListKind(list) !== 'products' && list.items.filter(i => !i.removed && rows.some(r => r.itemIds.includes(i.id)) && remainingQuantities(list, i).length > 0).map(item =>
      <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Vérifier le complément de ${item.name}`} onPress={() => setSelected(item.id)} style={s.notice}>
        <Text style={s.body}>{item.name} · encore {quantityLabel(remainingQuantities(list, item))}</Text>
        {list.assignment?.stale && <Text style={s.requiredItem}>Recalculer les prix pour les compléments.</Text>}
      </Pressable>)}
    {list.items.some(i => !i.removed && i.coverage_status === 'owned') && <View style={{ gap: 8 }}><Text style={s.sectionTitle}>Déjà disponible</Text>{list.items.filter(i => !i.removed && i.coverage_status === 'owned').map(manualRow)}</View>}
    {list.items.some(item => item.removed) && <View style={{ gap: 8 }}>
      <RecipeButton title={`${list.kind === 'products' ? 'Produits retirés' : 'Items retirés'} (${list.items.filter(item => item.removed).length})`} variant="neutral"
        accessibilityState={{ expanded: showRemoved }} onPress={() => setShowRemoved(!showRemoved)} />
      {showRemoved && list.items.filter(item => item.removed).map(item => <RecipeButton key={item.id} title={`Restaurer ${item.name}`} variant="neutral"
        disabled={locked || list.totals.item_count >= 500} onPress={() => void onCommand(listCommand(`${listsPath}/${list.id}/items/${item.id}`,
          { expected_revision: list.revision, removed: false }, 'PATCH'))} />)}
    </View>}
    {selectedItem && <ListArticleSheet key={selectedItem.id} item={selectedItem} list={list} commandError={error} disabled={disabled} onClose={() => setSelected(null)} onCommand={onCommand} />}
  </View>;
}
