import { api } from './api';
import { fetchList } from './shoppingLists';
import type { ShoppingDetail, ShoppingPin, ShoppingPins } from '../types/shoppingLists';

export const pinPath = '/api/v1/shopping-list-pin';
export async function fetchPin(user: string) {
  return (await api<ShoppingDetail<ShoppingPin>>(pinPath, {}, true, 15000, user)).item;
}
export async function loadPinnedList(user: string) {
  const pin = await fetchPin(user);
  if (!pin.list_id) return null;
  const list = await fetchList(pin.list_id, user);
  return ['draft', 'active'].includes(list.status) ? list : null;
}

export const pinsPath = '/api/v1/shopping-list-pins';
export async function fetchPins(user: string) {
  return (await api<ShoppingDetail<ShoppingPins>>(pinsPath, {}, true, 15000, user)).item;
}
export async function loadPinnedLists(user: string) {
  const pins = await fetchPins(user);
  // Les identifiants viennent de la préférence complète, sans limite des listes récentes.
  const lists = await Promise.all(pins.list_ids.map(id => fetchList(id, user)));
  return lists.filter(list => ['draft', 'active'].includes(list.status));
}
