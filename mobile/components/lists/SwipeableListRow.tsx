import { useEffect, useMemo, useState } from 'react';
import { Animated, Modal, PanResponder, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { listCommand, listsPath } from '../../services/shoppingLists';
import { pinsPath } from '../../services/shoppingAccess';
import { templatesPath } from '../../services/shoppingReuse';
import type { ShoppingListDeleted, ShoppingListRead, ShoppingPins, ShoppingTemplateRead } from '../../types/shoppingLists';
import { RecipeButton, recipeColors as c, recipeStyles as s } from '../recipes';
import ListSummaryRow from './ListSummaryRow';
import { useListCommand } from './useListCommand';

const ACTION_WIDTH = 204;

type Props = {
  list: ShoppingListRead; pinned: boolean; pinsReady: boolean; open: boolean;
  onReveal: (open: boolean) => void; onOpen: () => void;
  onChanged: () => void; onPinsChanged: () => void; onFavoriteAdded: () => void;
};

export default function SwipeableListRow({ list, pinned, pinsReady, open, onReveal, onOpen, onChanged, onPinsChanged, onFavoriteAdded }: Props) {
  const [translation] = useState(() => new Animated.Value(0));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const favorite = useListCommand<ShoppingTemplateRead>(`recent-favorite:${list.id}`);
  const pin = useListCommand<ShoppingPins>(`pins:${list.id}`);
  const deletion = useListCommand<ShoppingListDeleted>(`delete:${list.id}`);
  const busy = favorite.locked || pin.locked || deletion.locked;
  const pending = favorite.pending || pin.pending || deletion.pending;
  const error = favorite.error || pin.error || deletion.error;

  useEffect(() => {
    Animated.timing(translation, { toValue: open ? -ACTION_WIDTH : 0, duration: 180, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [open, translation]);

  const gesture = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => !pending && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5 && (open || g.dx < 0),
    onPanResponderGrant: () => translation.stopAnimation(),
    onPanResponderMove: (_, g) => translation.setValue(Math.max(-ACTION_WIDTH, Math.min(0, (open ? -ACTION_WIDTH : 0) + g.dx))),
    onPanResponderRelease: (_, g) => {
      const reveal = g.dx < -45 || (open && g.dx < 45);
      onReveal(reveal);
      Animated.timing(translation, { toValue: reveal ? -ACTION_WIDTH : 0, duration: 180, useNativeDriver: Platform.OS !== 'web' }).start();
    },
    onPanResponderTerminate: () => Animated.timing(translation, { toValue: open ? -ACTION_WIDTH : 0, duration: 180, useNativeDriver: Platform.OS !== 'web' }).start(),
  }), [open, pending, onReveal, translation]);

  async function saveFavorite() {
    const result = await favorite.run(favorite.pending ?? listCommand(templatesPath, {
      source_list_id: list.id, source_revision: list.revision, name: list.name, include_choices: false,
    }));
    if (result) { onReveal(false); onFavoriteAdded(); onChanged(); }
  }
  async function togglePin() {
    const result = await pin.run(pin.pending ?? listCommand(`${pinsPath}/${list.id}`, { pinned: !pinned }, 'PUT'));
    if (result) { onReveal(false); onPinsChanged(); }
  }
  async function remove() {
    const result = await deletion.run(deletion.pending ?? listCommand(`${listsPath}/${list.id}`, { expected_revision: list.revision }, 'DELETE'));
    if (result?.deleted) { setConfirmDelete(false); onReveal(false); onChanged(); onPinsChanged(); }
  }
  function closeConfirmation() { if (!deletion.busy && !deletion.pending) setConfirmDelete(false); }

  return <View>
    <View style={{ overflow: 'hidden', borderRadius: 12, backgroundColor: c.background }}>
      {/* Le panneau reste hors du bloc et transparent au repos pour éviter les liserés colorés. */}
      <Animated.View accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: ACTION_WIDTH, flexDirection: 'row',
          transform: [{ translateX: translation.interpolate({ inputRange: [-ACTION_WIDTH, 0], outputRange: [0, ACTION_WIDTH], extrapolate: 'clamp' }) }],
          opacity: translation.interpolate({ inputRange: [-1, 0], outputRange: [1, 0], extrapolate: 'clamp' }) }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Enregistrer ${list.name} dans les listes favorites`} disabled={busy || !open}
          onPress={() => void saveFavorite()} style={({ pressed }) => ({ flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: '#87603f', opacity: pressed || busy ? 0.65 : 1 })}>
          <MaterialCommunityIcons name="heart-outline" size={27} color="white" accessible={false} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${pinned ? 'Désépingler' : 'Épingler'} ${list.name} ${pinned ? 'de' : 'sur'} l’Accueil`}
          accessibilityState={{ selected: pinned, disabled: busy || !pinsReady }} disabled={busy || !pinsReady || !open}
          onPress={() => void togglePin()} style={({ pressed }) => ({ flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: c.green, opacity: pressed || busy || !pinsReady ? 0.65 : 1 })}>
          <MaterialCommunityIcons name={pinned ? 'pin-off-outline' : 'pin-outline'} size={27} color="white" accessible={false} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Supprimer ${list.name}`} disabled={busy || !open}
          onPress={() => setConfirmDelete(true)} style={({ pressed }) => ({ flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: c.warning, opacity: pressed || busy ? 0.65 : 1 })}>
          <MaterialCommunityIcons name="trash-can-outline" size={27} color="white" accessible={false} />
        </Pressable>
      </Animated.View>
      <Animated.View {...gesture.panHandlers} style={{ transform: [{ translateX: translation }], backgroundColor: c.background, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, minWidth: 0 }}><ListSummaryRow list={list} onPress={() => open ? onReveal(false) : onOpen()} /></View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Actions pour ${list.name}`} accessibilityHint="Favoris, épinglage sur l’Accueil et suppression."
          accessibilityState={{ expanded: open }} onPress={() => onReveal(!open)}
          style={{ width: 48, minHeight: 64, alignItems: 'center', justifyContent: 'center' }}>
          <MaterialCommunityIcons name={pinned ? 'pin' : 'dots-horizontal'} size={22} color={c.green} accessible={false} />
        </Pressable>
      </Animated.View>
    </View>
    {!!error && <Text accessibilityRole="alert" style={s.requiredItem}>{error}</Text>}
    {!!pending && <RecipeButton title="Reprendre l’enregistrement" variant="neutral" disabled={favorite.busy || pin.busy || deletion.busy}
      onPress={() => void (favorite.pending ? saveFavorite() : pin.pending ? togglePin() : remove())} />}
    <Modal visible={confirmDelete} transparent animationType="fade" onRequestClose={closeConfirmation}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 20, backgroundColor: '#0007' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Annuler la suppression" onPress={closeConfirmation}
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} />
        <SafeAreaView accessibilityViewIsModal onAccessibilityEscape={closeConfirmation} edges={['left', 'right', 'top', 'bottom']}
          style={{ maxHeight: '85%', borderRadius: 22, backgroundColor: c.background, padding: 20 }}>
          <ScrollView contentContainerStyle={{ gap: 16 }}>
            <Text accessibilityRole="header" style={s.sectionTitle}>Supprimer cette liste ?</Text>
            <Text style={s.body}>La liste « {list.name} » et ses achats seront supprimés. Les listes favorites seront conservées.</Text>
            {!!deletion.error && <Text accessibilityRole="alert" style={s.requiredItem}>{deletion.error}</Text>}
            <RecipeButton title={deletion.pending ? 'Reprendre la suppression' : 'Supprimer'} disabled={!deletion.ready || deletion.busy}
              style={{ backgroundColor: c.warning }} onPress={() => void remove()} />
            <RecipeButton title="Annuler" variant="neutral" disabled={deletion.busy || !!deletion.pending} onPress={closeConfirmation} />
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  </View>;
}
