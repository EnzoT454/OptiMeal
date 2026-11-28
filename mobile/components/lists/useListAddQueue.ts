import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { readAccountJSON, writeAccountJSON } from '../../services/accountStorage';
import { sendListCommand, type ListCommand } from '../../services/shoppingLists';
import { ShoppingAddQueue, type AddQueueState, type AddResource, type QueuedAdd } from '../../services/shoppingAddQueue';

export function useListAddQueue<T extends AddResource>(scope: string, value: T | null,
  accept: (value: T) => void, refresh: () => Promise<T>) {
  const { session } = useAuth();
  const user = session?.user.id;
  const identity = `${user}:${scope}`;
  const latest = useRef({ identity, value, accept, refresh });
  useLayoutEffect(() => { latest.current = { identity, value, accept, refresh }; });
  const queue = useRef<ShoppingAddQueue<T> | null>(null);
  const empty: AddQueueState = { ready: false, busy: false, paused: false, error: '', entries: [] };
  const [stored, setState] = useState({ identity: '', state: empty });
  useEffect(() => {
    if (!user) return;
    const storageKey = `shopping-adds.${scope}`;
    const current = new ShoppingAddQueue<T>({
      current: () => latest.current.identity === identity ? latest.current.value : null,
      read: () => readAccountJSON<QueuedAdd[]>(user, storageKey, []),
      write: entries => writeAccountJSON(user, storageKey, entries),
      send: intent => sendListCommand<T>(intent, user),
      refresh: () => latest.current.refresh(),
      accept: result => {
        if (latest.current.identity !== identity) return;
        latest.current.value = result;
        latest.current.accept(result);
      },
      changed: state => { if (latest.current.identity === identity) setState({ identity, state }); },
    });
    queue.current = current;
    void current.load();
    return () => { current.dispose(); queue.current = null; };
  }, [identity, scope, user]);
  const state = stored.identity === identity ? stored.state : empty;
  return { ...state, locked: !state.ready || state.entries.length > 0,
    enqueue: (intent: ListCommand) => latest.current.identity === identity ? queue.current?.enqueue(intent) ?? Promise.resolve(false) : Promise.resolve(false),
    resume: (discard = false) => latest.current.identity === identity ? queue.current?.resume(discard) : undefined,
  };
}
