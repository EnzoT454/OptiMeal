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
import { useToast } from '../Toast';

const ACTION_WIDTH = 204;

type Props = {
  list: ShoppingListRead; pinned: boolean; pinsReady: boolean; open: boolean;
  // La liste favorite créée à partir de cette liste, s'il y en a une (cœur plein)
  favoriteTemplate: Pick<ShoppingTemplateRead, 'id' | 'revision'> | null;
  onReveal: (open: boolean) => void; onOpen: () => void;
  onChanged: () => void; onPinsChanged: () => void; onFavoriteAdded: () => void;
};

export default function SwipeableListRow({ list, pinned, pinsReady, open, favoriteTemplate, onReveal, onOpen, onChanged, onPinsChanged, onFavoriteAdded }: Props) {
  const [translation] = useState(() => new Animated.Value(0));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [menu, setMenu] = useState(false); // « ⋯ » : menu en bas de l'écran
  const favorite = useListCommand<ShoppingTemplateRead>(`recent-favorite:${list.id}`);
  const unfavorite = useListCommand<ShoppingTemplateRead>(`recent-unfavorite:${list.id}`);
  const pin = useListCommand<ShoppingPins>(`pins:${list.id}`);
  const deletion = useListCommand<ShoppingListDeleted>(`delete:${list.id}`);
  const afficherToast = useToast();
  const busy = favorite.locked || unfavorite.locked || pin.locked || deletion.locked;
  const pending = favorite.pending || unfavorite.pending || pin.pending || deletion.pending;
  const error = favorite.error || unfavorite.error || pin.error || deletion.error;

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

  // annulation = true quand c'est le bouton « Annuler » du message : pas de nouveau message
  async function saveFavorite(annulation = false) {
    const result = await favorite.run(favorite.pending ?? listCommand(templatesPath, {
      source_list_id: list.id, source_revision: list.revision, name: list.name, include_choices: false,
    }));
    if (!result) return;
    onReveal(false); onChanged();
    if (result.already_saved) {
      afficherToast({ message: 'Cette liste est déjà dans vos favoris.', icone: 'heart' });
      return;
    }
    if (annulation) return;
    onFavoriteAdded();
    afficherToast({ message: 'Ajoutée à tes favoris', icone: 'heart',
      annuler: () => { void removeFavorite(result, true); } });
  }
  // Cœur plein : retirer la liste favorite au lieu d'en créer une autre copie
  async function removeFavorite(template: Pick<ShoppingTemplateRead, 'id' | 'revision'>, annulation = false) {
    const result = await unfavorite.run(unfavorite.pending ?? listCommand(`${templatesPath}/${template.id}`,
      { expected_revision: template.revision }, 'DELETE'));
    if (!result) return;
    onReveal(false); onChanged();
    if (annulation) return;
    afficherToast({ message: 'Retirée de tes favoris', icone: 'heart-off-outline',
      annuler: () => { void saveFavorite(true); } });
  }
  async function togglePin(next = !pinned, annulation = false) {
    const result = await pin.run(pin.pending ?? listCommand(`${pinsPath}/${list.id}`, { pinned: next }, 'PUT'));
    if (!result) return;
    onReveal(false); onPinsChanged();
    if (annulation) return;
    const isPinned = result.list_ids.includes(list.id);
    afficherToast({ message: isPinned ? 'Épinglée sur l’Accueil' : 'Retirée de l’Accueil',
      icone: isPinned ? 'pin' : 'pin-off-outline',
      annuler: () => { void togglePin(!isPinned, true); } });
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
        {/* Cœur plein = déjà en favori : un appui la retire (plus de copie en double) */}
        <Pressable accessibilityRole="button" accessibilityState={{ selected: !!favoriteTemplate }}
          accessibilityLabel={favoriteTemplate ? `Retirer ${list.name} des listes favorites` : `Enregistrer ${list.name} dans les listes favorites`} disabled={busy || !open}
          onPress={() => void (favoriteTemplate ? removeFavorite(favoriteTemplate) : saveFavorite())}
          style={({ pressed }) => ({ flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: '#87603f', opacity: pressed || busy ? 0.65 : 1 })}>
          <MaterialCommunityIcons name={favoriteTemplate ? 'heart' : 'heart-outline'} size={27} color="white" accessible={false} />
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
        <View style={{ flex: 1, minWidth: 0 }}><ListSummaryRow list={list} onPress={() => open ? onReveal(false) : onOpen()} onLongPress={() => { onReveal(false); setMenu(true); }} /></View>
        {/* « ⋯ » ouvre le menu en bas (glisser vers la gauche montre toujours les 3 boutons) */}
        <Pressable accessibilityRole="button" accessibilityLabel={`Options pour ${list.name}`} accessibilityHint="Favoris, épinglage sur l’Accueil et suppression."
          accessibilityState={{ expanded: menu }} onPress={() => { onReveal(false); setMenu(true); }}
          style={{ width: 48, minHeight: 64, alignItems: 'center', justifyContent: 'center' }}>
          <MaterialCommunityIcons name={pinned ? 'pin' : 'dots-horizontal'} size={22} color={c.green} accessible={false} />
        </Pressable>
      </Animated.View>
    </View>
    {!!error && <Text accessibilityRole="alert" style={s.requiredItem}>{error}</Text>}
    {!!pending && <RecipeButton title="Reprendre l’enregistrement" variant="neutral" disabled={favorite.busy || unfavorite.busy || pin.busy || deletion.busy}
      onPress={() => void (favorite.pending ? saveFavorite()
        : unfavorite.pending ? unfavorite.run(unfavorite.pending).then(result => { if (result) onChanged(); })
        : pin.pending ? togglePin() : remove())} />}
    <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0007' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer les options" onPress={() => setMenu(false)} style={{ flex: 1 }} />
        <SafeAreaView accessibilityViewIsModal onAccessibilityEscape={() => setMenu(false)} edges={['bottom', 'left', 'right']}
          style={{ backgroundColor: c.background, padding: 20, borderTopLeftRadius: 22, borderTopRightRadius: 22 }}>
          <ScrollView contentContainerStyle={{ gap: 12 }}>
            <Text accessibilityRole="header" style={s.sectionTitle} numberOfLines={2}>{list.name}</Text>
            {/* Mêmes mots et même ordre que le menu « ⋯ » de la page de la liste (Ma liste) */}
            <RecipeButton title="Ouvrir la liste" variant="neutral" onPress={() => { setMenu(false); onOpen(); }} />
            <RecipeButton title={pinned ? 'Ne plus épingler sur Accueil' : 'Épingler sur Accueil'} variant="neutral" disabled={busy || !pinsReady}
              onPress={() => { setMenu(false); void togglePin(); }} />
            <RecipeButton title={favoriteTemplate ? 'Retirer des listes favorites' : 'Enregistrer dans les listes favorites'} variant="neutral" disabled={busy}
              onPress={() => { setMenu(false); void (favoriteTemplate ? removeFavorite(favoriteTemplate) : saveFavorite()); }} />
            <RecipeButton title="Supprimer" variant="neutral" textStyle={{ color: c.warning }} disabled={busy}
              onPress={() => { setMenu(false); setConfirmDelete(true); }} />
            <RecipeButton title="Fermer" variant="neutral" onPress={() => setMenu(false)} />
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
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
