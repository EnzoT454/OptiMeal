import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RecipeButton, RecipeField, RecipeTitle, recipeColors, recipeStyles as s } from '../components/recipes';
import { useAuth } from '../context/AuthContext';
import { Message } from '../components/ui';
import { useToast } from '../components/Toast';
import PinListAction from '../components/lists/PinListAction';
import { SavedListTotals } from '../components/lists/SavedListCard';
import ListCourses from '../components/lists/ListCourses';
import ShoppingPriceNotice from '../components/lists/ShoppingPriceNotice';
import ListQuickAdd from '../components/lists/ListQuickAdd';
import { shoppingListKind, shoppingColors } from '../services/shoppingPresentation';
import type { ListCommand } from '../services/shoppingLists';
import { useListCommand } from '../components/lists/useListCommand';
import { useListAddQueue } from '../components/lists/useListAddQueue';
import ListAddStatus from '../components/lists/ListAddStatus';
import ListFeedback, { useListFeedback } from '../components/lists/ListFeedback';
import { recalculatePricesCommand, fetchList, listCommand, listsPath } from '../services/shoppingLists';
import type { ListStackParams } from '../types/navigation';
import type { ShoppingListRead, ShoppingListDeleted } from '../types/shoppingLists';

export default function ShoppingListDetailScreen({ route, navigation }: NativeStackScreenProps<ListStackParams, 'ShoppingDetail'>) {
  const { id } = route.params;
  const afficherToast = useToast();
  const { session } = useAuth();
  const userId = session?.user.id;
  const identity = `${userId}:${id}`;
  const feedback = useListFeedback(identity);
  const showFeedback = feedback.show;
  const currentIdentity = useRef(identity);
  currentIdentity.current = identity;
  const generation = useRef(0);
  const previousList = useRef<ShoppingListRead | null>(null);
  const [stored, setList] = useState<{ identity: string; value: ShoppingListRead } | null>(null);
  const list = stored?.identity === identity ? stored.value : null;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [options, setOptions] = useState(false);
  const [panel, setPanel] = useState<'rename' | 'delete' | null>(null);
  const [addingProducts, setAddingProducts] = useState(false);
  const [listName, setListName] = useState<string | null>(null);
  const command = useListCommand(id);
  const deletion = useListCommand<ShoppingListDeleted>(`delete:${id}`);
  const path = `${listsPath}/${id}`;
  function accept(value: ShoppingListRead) {
    if (currentIdentity.current !== identity || value.id !== id) return;
    setList(previous => previous?.identity === identity && previous.value.revision > value.revision ? previous : { identity, value });
  }
  const additions = useListAddQueue(id, list, accept, () => fetchList(id, userId));
  async function refresh() {
    if (!userId) return;
    const version = ++generation.current;
    setLoading(true); setError('');
    try { const value = await fetchList(id, userId); if (generation.current === version) accept(value); }
    catch (failure) { if (generation.current === version && currentIdentity.current === identity) setError(failure instanceof Error ? failure.message : 'Liste indisponible.'); }
    finally { if (generation.current === version && currentIdentity.current === identity) setLoading(false); }
  }
  useFocusEffect(useCallback(() => {
    previousList.current = null;
    setList(null); setPanel(null); setOptions(false); setListName(null);
    void refresh();
    return () => { generation.current++; };
  }, [identity]));
  async function send(intent: ListCommand) {
    if (currentIdentity.current !== identity) return false;
    if (intent.method === 'PUT' && (intent.path === `${path}/product-purchases` ||
      (intent.path.startsWith(`${path}/items/`) && intent.path.endsWith('/manual-purchase')))) {
      const body = intent.body as { item_id?: string };
      const itemId = body.item_id ?? intent.path.slice(`${path}/items/`.length).split('/')[0];
      return additions.enqueue({ ...intent, label: list?.items.find(item => item.id === itemId)?.name });
    }
    const version = generation.current;
    const result = await command.run(intent);
    if (!result || version !== generation.current || currentIdentity.current !== identity) return false;
    accept(result); if (panel === 'rename') setPanel(null); setListName(null); setError('');
    return true;
  }
  async function save(commandPath: string, body: object, method: 'POST' | 'PATCH' | 'PUT' = 'POST') {
    return send(command.pending ?? listCommand(commandPath, body, method));
  }
  useEffect(() => {
    const previous = previousList.current;
    previousList.current = list;
    if (list?.status === 'active' && list.totals.item_count > 0 && list.totals.remaining_item_count === 0
      && previous?.id === list.id && previous.totals.remaining_item_count > 0
      && list.totals.purchased_item_count > previous.totals.purchased_item_count) {
      showFeedback('Liste complète');
    }
  }, [list, showFeedback]);
  const kind = list ? shoppingListKind(list) : 'articles';
  const refreshNeeded = kind === 'products' && !!list?.items.some(item => !item.removed) && (!list.assignment || list.assignment.stale);
  const visibleWarnings = list?.warnings.filter(w => !['ESTIMATE_UNAVAILABLE', 'INCOMPATIBLE_UNITS', 'ESTIMATE_PARTIAL', 'CALENDAR_EXCLUSIONS'].includes(w.code)
    && !(kind === 'products' && ['COPY_PRODUCT_CHOICES', 'COMPARISON_STALE'].includes(w.code))) ?? [];
  const incompletePrices = kind !== 'articles' && list && !list.totals.estimate_complete
    && (list.totals.unpriced_item_count > 0 || list.warnings.some(w => w.code === 'ESTIMATE_PARTIAL'));
  const editable = list?.status === 'draft' || list?.status === 'active';
  const writingLocked = command.locked || deletion.locked || additions.locked || loading;
  const locked = writingLocked || !editable;
  const menuLocked = writingLocked || !list || panel !== null;
  useEffect(() => {
    navigation.setOptions({ headerRight: () => <Pressable accessibilityRole="button" accessibilityLabel="Options de la liste"
      accessibilityState={{ expanded: options, disabled: menuLocked }} disabled={menuLocked} onPress={() => setOptions(true)}
      style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
      <MaterialCommunityIcons name="dots-horizontal" size={26} color={recipeColors.green} accessible={false} />
    </Pressable> });
  }, [navigation, menuLocked, options]);
  function openPanel(next: 'rename') {
    if (!list || locked) return;
    setOptions(false); setPanel(next); setError('');
    if (next === 'rename') { setListName(list.name); }
  }
  async function remove() {
    const intent = deletion.pending ?? (list ? listCommand(path, { expected_revision: list.revision }, 'DELETE') : null);
    if (!intent) return;
    const result = await deletion.run(intent);
    if (result?.deleted && currentIdentity.current === identity) {
      // Le détail peut rester monté après navigation : fermer sa fenêtre avant le retour.
      setPanel(null); setOptions(false);
      navigation.navigate('Lists', { section: 'recent' });
    }
  }
  function closeOptions() {
    if (panel === 'delete' && (deletion.busy || deletion.pending)) return;
    setOptions(false);
    if (panel === 'delete') setPanel(null);
  }
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform?.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={64}>
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: recipeColors.background }} onStartShouldSetResponderCapture={() => { feedback.dismiss(); return false; }}>
    <View style={{ flex: 1 }}>
    <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={s.screen}>
    {loading && <ActivityIndicator accessibilityLabel="Chargement de la liste" color={recipeColors.green} />}
    <Message text={error || command.error} />
    <Message text={deletion.error} />
    {deletion.pending && panel !== 'delete' && <RecipeButton title="Reprendre la suppression" style={{ backgroundColor: recipeColors.warning }} disabled={deletion.busy} onPress={() => void remove()} />}
    {command.pending && <View style={s.notice}><Text style={s.sectionTitle}>Enregistrement à vérifier</Text>
      <Text style={s.body}>Reprends la demande précédente avant de modifier la liste. Ton ajout n’a pas été perdu.</Text>
      <RecipeButton title="Reprendre l’enregistrement" disabled={command.busy} onPress={() => void save(path, {})} />
    </View>}
    {!!error && <RecipeButton title="Réessayer" variant="neutral" disabled={command.busy || loading} onPress={() => void refresh()} />}
    {list && <>
      <RecipeTitle>{list.name}</RecipeTitle>
      {editable && panel === null && kind !== 'mixed' && <ListQuickAdd list={list}
        disabled={command.locked || deletion.locked || loading || !additions.ready || additions.paused}
        onCommand={additions.enqueue} onEditingChange={setAddingProducts} onAdded={name => feedback.show(`${name} ajouté !`)} />}
      <ListAddStatus inlineProgress={false} state={additions} onResume={discard => { void additions.resume(discard); }} />
      {kind === 'mixed' && <Text style={s.note}>Ancienne liste mixte conservée. Crée une liste d’items ou de produits pour de nouveaux ajouts.</Text>}
      {incompletePrices && <View accessible accessibilityLiveRegion="polite"
        style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 16, borderRadius: 14,
          backgroundColor: '#fff8e6', borderWidth: 1, borderColor: '#ead8aa' }}>
        <MaterialCommunityIcons name="alert-circle-outline" size={24} color="#8a6416" accessible={false} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text style={[s.label, { marginBottom: 0, color: shoppingColors.incomplete }]}>Certains prix sont inconnus</Text>
          <Text style={[s.body, { color: shoppingColors.incomplete }]}>Ce sous-total comprend uniquement les montants connus. Les articles sans prix restent dans la liste.</Text>
        </View>
      </View>}
      {refreshNeeded && <Text accessibilityLiveRegion="polite" style={s.note}>Veuillez actualiser les prix.</Text>}
      {visibleWarnings.map((w, i) => <Text key={i} style={s.requiredItem}>{w.message}</Text>)}
      {panel === 'rename' && <View style={{ gap: 12 }}>
        <RecipeField label="Nouveau nom" value={listName ?? ''} maxLength={120} editable={!locked} onChangeText={setListName} />
        <RecipeButton title="Enregistrer le nom" disabled={locked || !listName?.trim()} onPress={() => {
          if (listName?.trim()) void save(path, { expected_revision: list.revision, name: listName.trim() }, 'PATCH').then(saved => { if (saved) setPanel(null); });
        }} />
        <RecipeButton title="Annuler" variant="neutral" disabled={command.busy || !!command.pending} onPress={() => { setPanel(null); setListName(null); }} />
      </View>}
      {!list.items.some(i => !i.removed) && <Text style={s.body}>{kind === 'products' ? 'Aucun produit.' : 'Aucun item.'}</Text>}
      <ListCourses list={list} pendingChanges={additions.entries}
        purchaseDisabled={command.locked || deletion.locked || loading || !editable || panel !== null || !additions.ready || additions.paused}
        disabled={locked || panel !== null} error={command.error || additions.error} onCommand={send} />
      {list.status === 'draft' && <RecipeButton title="Utiliser cette liste" disabled={locked} onPress={() => void save(`${path}/activate`, { expected_revision: list.revision })} />}
      <ShoppingPriceNotice list={list} />
    </>}
    </ScrollView>
      <ListFeedback message={feedback.message} onDismiss={feedback.dismiss} />
    </View>
    {list && kind === 'products' && <View testID="shopping-fixed-summary" style={{ backgroundColor: recipeColors.light,
      borderTopWidth: 1, borderTopColor: recipeColors.border, paddingHorizontal: 16, paddingVertical: 10 }}>
      <SavedListTotals list={list} />
    </View>}
    {(options || panel === 'delete') && list && <Modal visible transparent animationType="fade" onRequestClose={closeOptions}>
      <View style={{ flex: 1, justifyContent: panel === 'delete' ? 'center' : 'flex-end', padding: panel === 'delete' ? 20 : 0, backgroundColor: '#0007' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={panel === 'delete' ? 'Annuler la suppression' : 'Fermer les options de la liste'} onPress={closeOptions}
          disabled={panel === 'delete' && (deletion.busy || !!deletion.pending)}
          style={panel === 'delete' ? { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } : { flex: 1, minHeight: 48 }} />
        <SafeAreaView accessibilityViewIsModal onAccessibilityEscape={closeOptions} edges={panel === 'delete' ? ['top', 'bottom', 'left', 'right'] : ['bottom', 'left', 'right']} style={{ maxHeight: '85%', backgroundColor: recipeColors.background, padding: 20, borderRadius: panel === 'delete' ? 22 : 0, borderTopLeftRadius: 22, borderTopRightRadius: 22 }}>
          <ScrollView contentContainerStyle={{ gap: 12 }}>
            {panel === 'delete' ? <>
              <Text accessibilityRole="header" style={s.sectionTitle}>Supprimer cette liste ?</Text>
              <Text style={s.body}>La liste « {list.name} » et ses achats seront supprimés définitivement. Les listes favorites seront conservées.</Text>
              <Message text={deletion.error} />
              <RecipeButton title={deletion.pending ? 'Reprendre la suppression' : 'Confirmer la suppression'} style={{ backgroundColor: recipeColors.warning }}
                disabled={deletion.busy || !deletion.ready || command.locked || additions.locked || loading} onPress={() => void remove()} />
              <RecipeButton title="Annuler" variant="neutral" disabled={deletion.busy || !!deletion.pending} onPress={closeOptions} />
            </> : <>
            <Text accessibilityRole="header" style={s.sectionTitle}>Options de la liste</Text>
            <RecipeButton title="Renommer la liste" variant="neutral" disabled={locked} onPress={() => openPanel('rename')} />
            {editable && kind === 'products' && list.items.some(item => !item.removed) && <>
              <RecipeButton title="Actualiser les prix" variant="neutral" disabled={locked || addingProducts} onPress={() => {
                setOptions(false); void send(recalculatePricesCommand(list, { refresh_date: true }));
              }} />
              {addingProducts && <Text style={s.note}>Valide l’ajout avec Entrée ou sélectionne un produit pour fermer la recherche.</Text>}
            </>}
            {editable ? <PinListAction id={id} disabled={locked} /> : <RecipeButton title="Épingler sur Accueil" variant="neutral" disabled onPress={() => {}} />}
            <RecipeButton title="Enregistrer dans les listes favorites" variant="neutral" disabled={writingLocked} onPress={() => {
              setOptions(false);
              if (list.favorite_template) afficherToast({ message: 'Cette liste est déjà dans vos favoris.', icone: 'heart' });
              else navigation.navigate('ReuseList', { id, revision: list.revision, mode: 'template' });
            }} />
            <RecipeButton title="Supprimer" variant="neutral" textStyle={{ color: recipeColors.warning }} disabled={writingLocked} onPress={() => { setOptions(false); setPanel('delete'); }} />
            </>}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>}
    </SafeAreaView>
  </KeyboardAvoidingView>;
}
