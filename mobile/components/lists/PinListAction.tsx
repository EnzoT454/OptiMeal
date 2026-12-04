import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { fetchPins, pinsPath } from '../../services/shoppingAccess';
import { listCommand } from '../../services/shoppingLists';
import type { ShoppingPins } from '../../types/shoppingLists';
import { RecipeButton } from '../recipes';
import { Message } from '../ui';
import { useToast } from '../Toast';
import { useListCommand } from './useListCommand';

export default function PinListAction({ id, disabled }: { id: string; disabled: boolean }) {
  const { session } = useAuth();
  const afficherToast = useToast();
  const user = session?.user.id;
  const current = useRef({ user, id });
  if (current.current.user !== user || current.current.id !== id) current.current = { user, id };
  const token = current.current;
  const [pin, setPin] = useState<{ user: string; value: ShoppingPins } | null>(null);
  const [error, setError] = useState('');
  const command = useListCommand<ShoppingPins>('pin');
  const pinned = pin !== null && pin.user === user && pin.value.list_ids.includes(id);
  useFocusEffect(useCallback(() => {
    let active = true; setPin(null); setError('');
    if (user) void fetchPins(user).then(value => { if (active && current.current === token) setPin({ user, value }); })
      .catch(() => { if (active && current.current === token) setError('Épinglage indisponible. Reviens sur cet écran pour réessayer.'); });
    return () => { active = false; };
  }, [user, id]));
  async function save(next = !pinned, annulation = false) {
    if (current.current !== token) return;
    const intent = command.pending ?? listCommand(`${pinsPath}/${id}`, { pinned: next }, 'PUT');
    const result = await command.run(intent);
    if (result && user && current.current === token) {
      // Replay may be older than a later preference: reread the authoritative value.
      try {
        const value = await fetchPins(user);
        if (current.current === token) {
          setPin({ user, value }); setError('');
          if (!annulation && intent.path === `${pinsPath}/${id}`) {
            const isPinned = value.list_ids.includes(id);
            afficherToast({ message: isPinned ? 'Épinglée sur l’Accueil' : 'Retirée de l’Accueil',
              icone: isPinned ? 'pin' : 'pin-off-outline',
              annuler: () => { void save(!isPinned, true); } });
          }
        }
      }
      catch { if (current.current === token) setError('Préférence enregistrée. Actualise pour vérifier la liste épinglée.'); }
    }
  }
  return <View style={{ gap: 8 }}>
    <RecipeButton title={command.pending ? 'Reprendre l’épinglage' : pinned ? 'Ne plus épingler sur Accueil' : 'Épingler sur Accueil'} variant="neutral"
      disabled={disabled || command.busy || !command.ready || (!pin && !command.pending)} onPress={() => void save()} />
    <Message text={error || command.error} />
  </View>;
}
