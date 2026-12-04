import type { ShoppingListRead } from '../types/shoppingLists';
import { localDate } from './shoppingLists';

function budgetAmount(list: ShoppingListRead): string {
  const [whole, fraction = ''] = list.totals.budget_known_amount.split('.');
  const cents = fraction.padEnd(2, '0');
  return cents === '00' ? whole : `${whole},${cents}`;
}

export function shoppingPriceText(list: ShoppingListRead): string | null {
  const selected = !list.assignment?.stale && list.assignment?.scenario.needs.some(need => need.lines.length > 0);
  const bought = list.product_purchases?.some(purchase => purchase.purchased_units > 0);
  if (!selected && !bought) return null;
  return `${list.totals.estimate_complete ? '' : '≈ '}${budgetAmount(list)} $`;
}

export const shoppingColors = {
  products: '#216b48', productsBackground: '#edf5ec',
  articles: '#315b86', articlesBackground: '#edf3fa', incomplete: '#655020',
};

// Le montant reste celui du serveur ; seule sa présentation indique un total incomplet.
export function shoppingPriceStyle(list: ShoppingListRead, knownColor: string) {
  return list.totals.estimate_complete
    ? { color: knownColor, fontFamily: 'DMSans_700Bold' }
    : { color: shoppingColors.incomplete, fontFamily: 'DMSans_700Bold' };
}

export function shoppingDateText(value: string): string {
  const date = new Date(value + 'T12:00:00');
  const label = date.toLocaleDateString('fr-CA', { weekday: 'short', day: 'numeric', month: 'short' });
  return `${value < localDate() ? 'En retard · ' : ''}${label}`;
}

// Les anciennes listes restent lisibles sans réécriture des données.
export function shoppingListKind(list: ShoppingListRead): 'articles' | 'products' | 'mixed' {
  if (list.kind) return list.kind;
  const active = list.items?.filter(item => !item.removed) ?? [];
  const selected = new Set(list.choices?.map(choice => choice.item_id) ?? []);
  for (const need of list.assignment?.scenario.needs ?? []) if (need.lines.length) for (const id of need.item_ids ?? []) selected.add(id);
  for (const purchase of list.product_purchases ?? []) if (purchase.purchased_units) for (const id of purchase.item_ids ?? []) selected.add(id);
  if (!selected.size) return 'articles';
  return active.some(item => !selected.has(item.id)) ? 'mixed' : 'products';
}

export function shoppingBudget(list: ShoppingListRead) {
  const text = shoppingPriceText(list);
  if (!text) return null;
  return {
    label: list.totals.estimate_complete ? 'Total' : 'Sous-total connu',
    amount: budgetAmount(list),
    text,
  };
}

export function shoppingStoreCount(list: ShoppingListRead): number {
  const stores = new Set<string>();
  function add(source?: { retailer?: string; store_id?: string | null }) {
    if (source?.retailer) stores.add(`${source.retailer}:${source.store_id ?? ''}`);
  }
  const active = new Set(list.items?.filter(item => !item.removed).map(item => item.id) ?? []);
  for (const choice of list.choices ?? []) if (active.has(choice.item_id)) add(list.assignment?.selected_products?.[choice.product_id]);
  for (const need of (!list.assignment?.stale ? list.assignment?.scenario.needs : []) ?? []) if (need.item_ids?.some(id => active.has(id))) {
    for (const line of need.lines) add(line.sale.raw_source);
  }
  for (const purchase of list.product_purchases ?? []) if (purchase.purchased_units > 0) add(purchase.line?.sale.raw_source);
  return stores.size;
}
