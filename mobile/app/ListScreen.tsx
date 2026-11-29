import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { RecipeButton, RecipeScreen, RecipeTitle, recipeColors, recipeStyles as s } from '../components/recipes';
import { useShoppingPage } from '../components/lists/useShoppingPage';
import SwipeableListRow from '../components/lists/SwipeableListRow';
import { useFocusEffect } from '@react-navigation/native';
import { fetchPins } from '../services/shoppingAccess';
import { useAuth } from '../context/AuthContext';
import { fetchLists } from '../services/shoppingLists';
import { fetchTemplates } from '../services/shoppingReuse';
import type { ShoppingTemplateIcon } from '../types/shoppingLists';
import type { ListStackParams } from '../types/navigation';

const modelIcons: Record<ShoppingTemplateIcon, ComponentProps<typeof MaterialCommunityIcons>['name']> = {
  basket: 'format-list-bulleted', cart: 'clipboard-list-outline', leaf: 'leaf', restaurant: 'silverware-fork-knife', home: 'home-outline',
};
const sectionStyle = {
  gap: 12,
  paddingTop: 16,
  borderTopWidth: 1,
  borderTopColor: recipeColors.border,
};

export default function ListScreen({ navigation, route }: NativeStackScreenProps<ListStackParams, 'Lists'>) {
  const { session } = useAuth();
  const user = session?.user.id;
  const [unseenFavoriteFor, setUnseenFavoriteFor] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [pins, setPins] = useState<{ key: string; ids: string[] } | null>(null);
  const [pinError, setPinError] = useState('');
  const [pinAttempt, setPinAttempt] = useState(0);
  const pinKey = `${user}:${pinAttempt}`;
  useFocusEffect(useCallback(() => {
    let active = true;
    setOpenId(null); setPins(null); setPinError('');
    if (user) void fetchPins(user).then(value => { if (active) setPins({ key: pinKey, ids: value.list_ids }); })
      .catch(() => { if (active) setPinError('Impossible de charger les listes épinglées.'); });
    return () => { active = false; };
  }, [user, pinKey]));
  const [section, setSection] = useState<'recent' | 'saved'>('recent');
  useEffect(() => {
    if (route?.params?.section) { setSection(route.params.section); if (route.params.section === 'saved') setUnseenFavoriteFor(null); navigation.setParams({ section: undefined }); }
  }, [route?.params?.section, navigation]);
  const current = useShoppingPage('lists:current', offset => fetchLists(offset, 'current', undefined, user, 5), item => item.id, route?.params?.refreshListId);
  const templates = useShoppingPage('templates', offset => fetchTemplates(offset, user), item => item.id);
  if (!session) return null; // The navigator handles sign-in before mounting personal screens.
  return <RecipeScreen>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      {/* Le titre prend la place qui reste ; le bouton + garde toujours sa taille (même avec une grande police) */}
      <View style={{ flex: 1, minWidth: 0 }}><RecipeTitle>Listes</RecipeTitle></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Créer une liste" onPress={() => navigation.navigate('CreateList')}
        style={{ width: 48, height: 48, flexShrink: 0, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: recipeColors.green }}>
        <MaterialCommunityIcons name="plus" size={28} color="white" accessible={false} />
      </Pressable>
    </View>
    <View style={{ flexDirection: 'row', padding: 4, gap: 4, borderRadius: 14, backgroundColor: recipeColors.light }}>
      {([{ value: 'recent', label: 'Listes récentes' }, { value: 'saved', label: 'Listes favorites' }] as const).map(option =>
        <Pressable key={option.value} accessibilityRole="tab" accessibilityLabel={option.label}
          accessibilityHint={option.value === 'saved' && unseenFavoriteFor === user ? 'Une nouvelle liste favorite a été ajoutée.' : undefined}
          accessibilityState={{ selected: section === option.value }} onPress={() => { setSection(option.value); setOpenId(null); if (option.value === 'saved') setUnseenFavoriteFor(null); }}
          style={{ flex: 1, minHeight: 48, paddingHorizontal: 6, paddingVertical: 12, borderRadius: 10,
            justifyContent: 'center', alignItems: 'center', backgroundColor: section === option.value ? recipeColors.green : 'transparent' }}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.2}
            style={[s.body, { fontFamily: 'DMSans_700Bold', textAlign: 'center', color: section === option.value ? 'white' : recipeColors.green }]}>{option.label}</Text>
          {option.value === 'saved' && section !== 'saved' && unseenFavoriteFor === user && <View accessible={false} pointerEvents="none"
            style={{ position: 'absolute', top: 7, right: 7, width: 9, height: 9, borderRadius: 5, backgroundColor: '#c33232', borderWidth: 1, borderColor: recipeColors.background }} />}
        </Pressable>)}
    </View>

    {section === 'recent' && <>
      <View style={sectionStyle}>
        {current.loading && <ActivityIndicator accessibilityLabel="Chargement des listes en cours" color={recipeColors.green} />}
        {!!current.error && <Text accessibilityRole="alert" style={s.requiredItem}>{current.error}</Text>}
        {!current.loading && !current.error && !current.items.length && <View style={{ gap: 10 }}><Text style={s.body}>Aucune liste pour le moment.</Text><RecipeButton title="Créer ma première liste" onPress={() => navigation.navigate('CreateList')} /></View>}
        {!!pinError && <View style={{ gap: 8 }}><Text accessibilityRole="alert" style={s.requiredItem}>{pinError}</Text><RecipeButton title="Réessayer l’épinglage" variant="neutral" onPress={() => setPinAttempt(value => value + 1)} /></View>}
        {current.items.slice(0, 5).map(list => <SwipeableListRow key={list.id} list={list}
          pinned={!!pins && pins.key === pinKey && pins.ids.includes(list.id)} pinsReady={!!pins && pins.key === pinKey}
          open={openId === list.id} onReveal={open => setOpenId(open ? list.id : null)}
          onOpen={() => navigation.navigate('ShoppingDetail', { id: list.id })}
          onFavoriteAdded={() => setUnseenFavoriteFor(user ?? null)}
          onChanged={() => { void current.load(); void templates.load(); }} onPinsChanged={() => setPinAttempt(value => value + 1)} />)}
        {!!current.error && <RecipeButton title="Réessayer" variant="neutral" disabled={current.loading} onPress={() => void current.load()} />}
        {current.total > 5 && <Pressable accessibilityRole="button" accessibilityLabel="Voir toutes les listes" onPress={() => navigation.navigate('AllLists')}
          style={{ alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', paddingRight: 16 }}><Text style={s.remove}>Voir tout</Text></Pressable>}
      </View>

    </>}
    {section === 'saved' && <View style={sectionStyle}>
      {templates.loading && <ActivityIndicator accessibilityLabel="Chargement des listes sauvegardées" color={recipeColors.green} />}
      {!!templates.error && <Text accessibilityRole="alert" style={s.requiredItem}>{templates.error}</Text>}
      {!templates.loading && !templates.error && !templates.items.length && <Text style={s.body}>Aucune liste sauvegardée.</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {templates.items.map(template => <Pressable key={template.id} accessibilityRole="button" accessibilityLabel={`Ouvrir la liste sauvegardée ${template.name}`}
          onPress={() => navigation.navigate('TemplateDetail', { id: template.id })}
          style={[s.choice, { flexBasis: '45%', flexGrow: 1, alignItems: 'center', gap: 8, paddingVertical: 16 }]}>
          <View style={s.filterCircle}><MaterialCommunityIcons name={modelIcons[template.icon]} size={28} color={recipeColors.green} accessible={false} /></View>
          <Text style={[s.body, { color: recipeColors.ink, textAlign: 'center' }]}>{template.name}</Text>
          <Text style={[s.note, { color: recipeColors.green }]}>Items</Text>
        </Pressable>)}
      </View>
      {!!templates.error && <RecipeButton title="Réessayer" variant="neutral" disabled={templates.loading} onPress={() => void templates.load()} />}
      {templates.items.length < templates.total && <RecipeButton title="Voir plus de listes sauvegardées" variant="neutral" disabled={templates.loading} onPress={() => void templates.load(true)} />}
    </View>}
  </RecipeScreen>;
}
