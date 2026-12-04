import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { Animated, Modal, PanResponder, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { listCommand, localDate } from '../../services/shoppingLists';
import { templatesPath } from '../../services/shoppingReuse';
import type { ShoppingListRead, ShoppingTemplateIcon, ShoppingTemplateRead } from '../../types/shoppingLists';
import { RecipeButton, recipeColors as c, recipeStyles as s } from '../recipes';
import { useListCommand } from './useListCommand';
import { useToast } from '../Toast';

// =====================================================================
// Une liste favorite dans l'onglet « Listes favorites », sur une ligne (comme les listes récentes).
//   - appui                      → ouvre la liste favorite
//   - glisser à gauche, ou appui long → Utiliser (vert) et Supprimer (rouge)
//   - « ⋯ »                      → le menu en bas de l'écran (Utiliser, Ouvrir et modifier, Supprimer)
// Supprimer : la ligne disparaît tout de suite, avec « Liste favorite supprimée · Annuler ».
// La vraie suppression part au serveur seulement après le message (si on n'a pas annulé).
// =====================================================================

const ACTION_WIDTH = 136;
const DELAI_SUPPRESSION = 2800; // un peu plus long que le message (2,5 s)

const icones: Record<ShoppingTemplateIcon, ComponentProps<typeof MaterialCommunityIcons>['name']> = {
  basket: 'format-list-bulleted', cart: 'clipboard-list-outline', leaf: 'leaf', restaurant: 'silverware-fork-knife', home: 'home-outline',
};

type Props = {
  template: ShoppingTemplateRead; open: boolean;
  onReveal: (open: boolean) => void; onOpen: () => void;
  onUsed: (listId: string) => void; onChanged: () => void;
};

export default function SwipeableTemplateRow({ template, open, onReveal, onOpen, onUsed, onChanged }: Props) {
  const [translation] = useState(() => new Animated.Value(0));
  const [menu, setMenu] = useState(false);
  const [masquee, setMasquee] = useState(false);
  const creation = useListCommand<ShoppingListRead>(`template-use:${template.id}`);
  const deletion = useListCommand<ShoppingTemplateRead>(`template-delete:${template.id}`);
  const afficherToast = useToast();
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busy = creation.locked || deletion.locked;
  const pending = creation.pending || deletion.pending;
  const error = creation.error || deletion.error;
  const nbArticles = template.items.length;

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

  // « Utiliser » : crée une nouvelle liste de courses à partir de cette favorite (comme dans la page de la favorite)
  async function utiliser() {
    setMenu(false);
    const result = await creation.run(creation.pending ?? listCommand(`${templatesPath}/${template.id}/instantiate`, {
      expected_template_revision: template.revision, name: template.name, purchase_date: localDate(), include_choices: false, activate: true,
    }));
    if (result) { onReveal(false); onUsed(result.id); }
  }

  async function envoyerSuppression() {
    minuterie.current = null;
    const result = await deletion.run(deletion.pending ?? listCommand(`${templatesPath}/${template.id}`,
      { expected_revision: template.revision }, 'DELETE'));
    if (result) onChanged();
    else setMasquee(false); // erreur : la ligne revient, avec le message d'erreur
  }

  // Si on quitte l'écran pendant le délai, la suppression part quand même
  const envoyerSiEnAttente = useRef(() => {});
  envoyerSiEnAttente.current = () => {
    if (minuterie.current) { clearTimeout(minuterie.current); void envoyerSuppression(); }
  };
  useEffect(() => () => envoyerSiEnAttente.current(), []);

  function supprimer() {
    setMenu(false); onReveal(false); setMasquee(true);
    minuterie.current = setTimeout(() => { void envoyerSuppression(); }, DELAI_SUPPRESSION);
    afficherToast({
      message: 'Liste favorite supprimée', icone: 'trash-can-outline',
      annuler: () => {
        if (minuterie.current) { clearTimeout(minuterie.current); minuterie.current = null; }
        setMasquee(false);
      },
    });
  }

  if (masquee) return null;

  return <View>
    <View style={{ overflow: 'hidden', borderRadius: 12, backgroundColor: c.background }}>
      {/* Actions cachées à droite, révélées en glissant (même principe que SwipeableListRow) */}
      <Animated.View accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: ACTION_WIDTH, flexDirection: 'row',
          transform: [{ translateX: translation.interpolate({ inputRange: [-ACTION_WIDTH, 0], outputRange: [0, ACTION_WIDTH], extrapolate: 'clamp' }) }],
          opacity: translation.interpolate({ inputRange: [-1, 0], outputRange: [1, 0], extrapolate: 'clamp' }) }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Utiliser ${template.name}`} disabled={busy || !open}
          onPress={() => void utiliser()} style={({ pressed }) => ({ flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: c.green, opacity: pressed || busy ? 0.65 : 1 })}>
          <MaterialCommunityIcons name="cart-arrow-right" size={27} color="white" accessible={false} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Supprimer ${template.name}`} disabled={busy || !open}
          onPress={supprimer} style={({ pressed }) => ({ flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: c.warning, opacity: pressed || busy ? 0.65 : 1 })}>
          <MaterialCommunityIcons name="trash-can-outline" size={27} color="white" accessible={false} />
        </Pressable>
      </Animated.View>

      <Animated.View {...gesture.panHandlers} style={{ transform: [{ translateX: translation }], backgroundColor: c.background,
        flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.border }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Ouvrir la liste favorite ${template.name}, ${nbArticles} article${nbArticles > 1 ? 's' : ''}`}
          accessibilityHint="Appui long pour ouvrir les options de la liste favorite."
          onPress={() => open ? onReveal(false) : onOpen()}
          onLongPress={() => { onReveal(false); setMenu(true); }} delayLongPress={350}
          style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}>
          <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.light }}>
            <MaterialCommunityIcons name={icones[template.icon] ?? 'format-list-bulleted'} size={22} color={c.green} accessible={false} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={{ fontFamily: 'DMSans_700Bold', fontSize: 16, lineHeight: 21, color: c.ink }} numberOfLines={2} maxFontSizeMultiplier={1.2}>
              {template.name}
            </Text>
            <Text style={s.note} maxFontSizeMultiplier={1.2}>{nbArticles} article{nbArticles > 1 ? 's' : ''}</Text>
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Options pour ${template.name}`} accessibilityHint="Ouvre le menu en bas de l’écran."
          accessibilityState={{ expanded: menu }} onPress={() => { onReveal(false); setMenu(true); }}
          style={{ width: 48, minHeight: 64, alignItems: 'center', justifyContent: 'center' }}>
          <MaterialCommunityIcons name="dots-horizontal" size={22} color={c.green} accessible={false} />
        </Pressable>
      </Animated.View>
    </View>

    {!!error && <Text accessibilityRole="alert" style={s.requiredItem}>{error}</Text>}
    {!!pending && <RecipeButton title="Reprendre l’enregistrement" variant="neutral" disabled={creation.busy || deletion.busy}
      onPress={() => void (creation.pending ? utiliser() : envoyerSuppression())} />}

    {/* « ⋯ » : menu en bas de l'écran, comme dans la page de la liste favorite */}
    <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0007' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer les options" onPress={() => setMenu(false)} style={{ flex: 1 }} />
        <SafeAreaView accessibilityViewIsModal onAccessibilityEscape={() => setMenu(false)} edges={['bottom', 'left', 'right']}
          style={{ backgroundColor: c.background, padding: 20, borderTopLeftRadius: 22, borderTopRightRadius: 22 }}>
          <ScrollView contentContainerStyle={{ gap: 12 }}>
            <Text accessibilityRole="header" style={s.sectionTitle} numberOfLines={2}>{template.name}</Text>
            <RecipeButton title="Utiliser cette liste" disabled={busy} onPress={() => void utiliser()} />
            <RecipeButton title="Ouvrir et modifier" variant="neutral" onPress={() => { setMenu(false); onOpen(); }} />
            <RecipeButton title="Supprimer la liste favorite" variant="neutral" textStyle={{ color: c.warning }} disabled={busy} onPress={supprimer} />
            <RecipeButton title="Fermer" variant="neutral" onPress={() => setMenu(false)} />
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  </View>;
}