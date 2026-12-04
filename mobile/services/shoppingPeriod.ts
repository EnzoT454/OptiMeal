import type { ShoppingPeriod } from '../types/shoppingLists';

export const SHOPPING_PERIOD_KEY = 'shopping-preview.period';

export function isShoppingPeriod(value: unknown): value is ShoppingPeriod {
  if (!value || typeof value !== 'object') return false;
  const { start_date, end_date } = value as ShoppingPeriod;
  function valid(date: unknown): date is string {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const parsed = new Date(`${date}T12:00:00`);
    return Number.isFinite(parsed.getTime()) && parsed.getFullYear() === Number(date.slice(0, 4))
      && parsed.getMonth() + 1 === Number(date.slice(5, 7)) && parsed.getDate() === Number(date.slice(8, 10));
  }
  return valid(start_date) && valid(end_date) && start_date <= end_date;
}

export function shoppingPeriodLabel(period: ShoppingPeriod): string {
  const label = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short', year: 'numeric' });
  return period.start_date === period.end_date ? label(period.start_date) : `${label(period.start_date)} – ${label(period.end_date)}`;
}
