import { useEffect, useRef, useState } from 'react';
import { readAccountJSON, writeAccountJSON } from '../../services/accountStorage';
import { isShoppingPeriod, SHOPPING_PERIOD_KEY } from '../../services/shoppingPeriod';
import type { ShoppingPeriod } from '../../types/shoppingLists';

export function useShoppingPeriod(user: string | null) {
  const generation = useRef(0);
  const [stored, setStored] = useState<{ user: string | null; period: ShoppingPeriod | null; error: string } | null>(null);
  useEffect(() => {
    const version = ++generation.current;
    void readAccountJSON<unknown>(user, SHOPPING_PERIOD_KEY, null).then(value => {
      if (version === generation.current) setStored({ user, period: isShoppingPeriod(value) ? value : null, error: '' });
    }).catch(() => {
      if (version === generation.current) setStored({ user, period: null, error: 'Impossible de retrouver la dernière période. Tu peux en choisir une nouvelle.' });
    });
    return () => { generation.current = version + 1; };
  }, [user]);
  async function select(period: ShoppingPeriod) {
    if (!user || !isShoppingPeriod(period)) return false;
    const version = generation.current;
    try {
      await writeAccountJSON(user, SHOPPING_PERIOD_KEY, period);
      if (version !== generation.current) return false;
      setStored({ user, period, error: '' });
      return true;
    } catch {
      if (version === generation.current) setStored(previous => ({ user, period: previous?.user === user ? previous.period : null,
        error: 'Impossible de conserver la période. Réessaie.' }));
      return false;
    }
  }
  const current = stored?.user === user ? stored : null;
  return { ready: !!current, period: current?.period ?? null, error: current?.error ?? '', select };
}
