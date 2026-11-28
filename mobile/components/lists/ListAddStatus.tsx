import { Text, View } from 'react-native';
import type { AddQueueState } from '../../services/shoppingAddQueue';
import { RecipeButton, recipeStyles as s } from '../recipes';

export default function ListAddStatus({ state, onResume, inlineProgress = true }: { inlineProgress?: boolean; state: AddQueueState; onResume: (discard?: boolean) => void }) {
  if ((!state.entries.length || (!inlineProgress && !state.paused)) && !state.error) return null;
  const refused = state.entries[0]?.intent;
  const purchaseRefused = refused?.method === 'PUT' && (refused.path.endsWith('/manual-purchase') || refused.path.endsWith('/product-purchases'));
  return <View style={s.notice}>
    {state.entries.map((entry, index) => {
      const body = entry.intent.body as { name?: string; removed?: boolean; items?: { name: string }[] };
      const name = entry.intent.label ?? (body.items ? body.items[body.items.length - 1]?.name : body.name);
      return <Text key={entry.intent.key} accessibilityLiveRegion="polite" style={s.body}>
        {name} · {state.paused ? 'À reprendre' : index === 0 && state.busy ? body.removed ? 'Retrait…' : 'Enregistrement…' : 'En attente…'}
      </Text>;
    })}
    {!!state.error && <Text accessibilityRole="alert" style={s.requiredItem}>{state.error}</Text>}
    {state.paused && <RecipeButton title="Reprendre les modifications" disabled={state.busy} onPress={() => onResume()} />}
    {state.paused && state.entries[0]?.rejected && <RecipeButton title={(state.entries[0].intent.body as { removed?: boolean }).removed ? 'Abandonner le retrait refusé' : purchaseRefused ? 'Abandonner le cochage refusé' : 'Retirer l’ajout refusé'} variant="neutral" disabled={state.busy} onPress={() => onResume(true)} />}
  </View>;
}
