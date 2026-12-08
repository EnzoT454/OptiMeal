const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function overview({ file = 'app/ListScreen.tsx', empty = false, total = 6, error = '', refreshListId, favoriteReference = null } = {}) {
  const calls = [], navigations = [], loads = [], params = [];
  const slots = [], refs = []; let cursor = 0, refCursor = 0;
  const page = (scope) => ({ items: empty ? [] : scope === 'templates' ? [{ id: 'template', name: 'Semaine', icon: 'leaf' }]
    : Array.from({ length: scope.includes('current') ? 7 : 5 }, (_, i) => ({ id: `${scope}-${i}`, name: `Courses ${i}`, favorite_template: favoriteReference })),
    total: empty ? 0 : total, loading: false, error, load: async append => loads.push([scope, append]) });
  const jsx = (type, props) => ({ type, props: props ?? {} }), exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, require(name) {
    if (name === '@react-navigation/native') return { useFocusEffect() {} };
    if (name.endsWith('shoppingAccess')) return { fetchPins: async () => ({ list_ids: [] }) };
    if (name === 'react') return { useRef: initial => { const i = refCursor++; return refs[i] ?? (refs[i] = { current: initial }); }, useCallback: fn => fn, useEffect: fn => fn(), useState: initial => { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }]; } };
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === 'react-native') return { View: 'View', Text: 'Text', Pressable: 'Pressable', ActivityIndicator: 'Spinner' };
    if (name.includes('@expo/vector-icons')) return { __esModule: true, default: 'Icon' };
    if (name.endsWith('/recipes')) return { RecipeButton: 'Button', RecipeScreen: 'Screen', RecipeTitle: 'Title', recipeStyles: {}, recipeColors: {} };
    if (name.endsWith('AuthContext')) return { useAuth: () => ({ session: { user: { id: 'alice' } } }) };
    if (name.endsWith('useShoppingPage')) return { useShoppingPage(scope, fetch, keyOf, refreshKey) { calls.push(['page', scope, fetch, refreshKey]); return page(scope); } };
    if (name.endsWith('shoppingLists')) return { fetchLists: async (...args) => calls.push(['lists', ...args]) };
    if (name.endsWith('shoppingReuse')) return { fetchTemplates: async (...args) => calls.push(['templates', ...args]) };
    if (name.endsWith('SwipeableListRow') || name.endsWith('ListSummaryRow')) return { __esModule: true, default: 'Row' };
    // Listes favorites : une ligne par favorite (glisser = Utiliser / Supprimer), testée à part
    if (name.endsWith('SwipeableTemplateRow')) return { __esModule: true, default: 'TemplateRow' };
    // « Utiliser » une favorite ouvre la nouvelle liste
    if (name.endsWith('shoppingNavigation')) return { shoppingListStack: id => ({ index: 0, routes: [{ name: 'ShoppingDetail', params: { id } }] }) };
    throw new Error(name);
  } });
  const render = () => { cursor = 0; refCursor = 0; return exports.default({ route: { params: { refreshListId } }, navigation: { setParams: value => params.push(value), navigate: (...args) => navigations.push(args) } }); };
  return { render, calls, navigations, loads, params };
}
function nodes(tree) { if (!tree || typeof tree !== 'object') return []; if (Array.isArray(tree)) return tree.flatMap(nodes); return [tree, ...nodes(tree.props?.children), ...nodes(tree.props?.flottant)]; }
const text = tree => nodes(tree).flatMap(node => [].concat(node.props.children ?? [])).filter(v => typeof v === 'string').join(' ');
test('Liste : deux sections comme Recettes, récentes sélectionnée et création directe', () => {
  const h = overview(), tree = h.render(), all = nodes(tree);
  assert.equal(all.find(n => n.type === 'Title').props.children, 'Listes');
  assert.deepEqual(all.filter(n => n.props.accessibilityRole === 'tab').map(n => [n.props.accessibilityLabel, n.props.accessibilityState.selected]),
    [['Listes récentes', true], ['Listes favorites', false]]);
  assert.deepEqual(all.filter(n => n.props.accessibilityRole === 'header').map(n => n.props.children), []);
  assert.doesNotMatch(text(tree), /Mes modèles|Il s’agit de vos listes sauvegardées/);
  all.find(n => n.props.accessibilityLabel === 'Créer une liste').props.onPress(); assert.deepEqual(h.navigations[0], ['CreateList']);
  const favoritesTab = () => nodes(h.render()).find(n => n.props.accessibilityLabel === 'Listes favorites');
  assert.equal(favoritesTab().props.accessibilityHint, undefined);
  all.find(n => n.type === 'Row').props.onFavoriteAdded();
  assert.match(favoritesTab().props.accessibilityHint, /nouvelle liste favorite/);
  assert.ok(nodes(h.render()).some(n => n.props.style?.backgroundColor === '#c33232'));
  favoritesTab().props.onPress();
  assert.equal(favoritesTab().props.accessibilityHint, undefined);
  assert.equal(nodes(h.render()).some(n => n.props.style?.backgroundColor === '#c33232'), false);
  nodes(h.render()).find(n => n.props.accessibilityLabel === 'Listes récentes').props.onPress();
  assert.equal(favoritesTab().props.accessibilityHint, undefined);

});
test('récentes : cinq lignes au maximum, Voir tout à gauche et aucun historique', async () => {
  const h = overview(), tree = h.render();
  assert.equal(nodes(tree).filter(n => n.type === 'Row').length, 5);
  assert.doesNotMatch(text(tree), /Historique/);
  assert.equal(h.calls.some(c => String(c[1]).includes('history')), false);
  await h.calls.find(c => c[1] === 'lists:current')[2](0);
  const request = h.calls.find(c => c[0] === 'lists'); assert.equal(request[2], 'current'); assert.equal(request[5], 5);
  const more = nodes(tree).find(n => n.props.accessibilityLabel === 'Voir toutes les listes');
  assert.equal(more.props.style.alignSelf, 'flex-start');
  more.props.onPress(); assert.deepEqual(h.navigations[0], ['AllLists']);
  assert.equal(nodes(overview({ total: 5 }).render()).some(n => n.props.accessibilityLabel === 'Voir toutes les listes'), false);
});

test('le cœur utilise la référence serveur même si la favorite est absente de la page des modèles', () => {
  const reference = { id: 'favorite-page-suivante', revision: 4 };
  const h = overview({ favoriteReference: reference });
  for (const row of nodes(h.render()).filter(n => n.type === 'Row')) {
    assert.equal(row.props.favoriteTemplate, reference);
  }
});
test('sections vides : les listes sauvegardées et leur description sont réservées à Listes favorites', () => {
  const h = overview({ empty: true }), tree = h.render();
  assert.match(text(tree), /Aucune liste pour le moment/);
  assert.doesNotMatch(text(tree), /Aucune liste sauvegardée|Aucune liste favorite|Il s’agit/);
  assert.equal(nodes(tree).some(n => n.props.accessibilityLabel === 'Voir tout l’historique'), false);
  nodes(tree).find(n => n.props.accessibilityLabel === 'Listes favorites').props.onPress();
  const saved = h.render();
  assert.doesNotMatch(text(saved), /Il s’agit de vos listes sauvegardées/); assert.match(text(saved), /Aucune liste favorite/);
  assert.doesNotMatch(text(saved), /Aucune liste pour le moment|Mes modèles/);
});
test('Listes favorites : ouvrir une liste sauvegardée, pagination, puis revenir aux récentes', async () => {
  const h = overview();
  nodes(h.render()).find(n => n.props.accessibilityLabel === 'Listes favorites').props.onPress();
  // Une ligne par favorite (SwipeableTemplateRow), qui reçoit la favorite et sait l'ouvrir
  const tree = h.render(), saved = nodes(tree).find(n => n.type === 'TemplateRow' && n.props.template.name === 'Semaine');
  assert.ok(saved); assert.equal(saved.props.template.icon, 'leaf');
  assert.equal(nodes(tree).some(n => n.type === 'Row'), false);
  saved.props.onOpen(); assert.deepEqual(JSON.parse(JSON.stringify(h.navigations[0])), ['TemplateDetail', { id: 'template' }]);
  await nodes(tree).find(n => n.props.title === 'Voir plus de listes sauvegardées').props.onPress();
  assert.deepEqual(h.loads[0], ['templates', true]);
  nodes(tree).find(n => n.props.accessibilityLabel === 'Listes récentes').props.onPress();
  assert.ok(nodes(h.render()).some(n => n.type === 'Row'));
  assert.doesNotMatch(text(h.render()), /Il s’agit/);
});
test('historique complet : montrer toutes les lignes chargées puis paginer', async () => {
  const h = overview({ file: 'app/ShoppingAllListsScreen.tsx' }), tree = h.render();
  assert.equal(nodes(tree).filter(n => n.type === 'Row').length, 5);
  await nodes(tree).find(n => n.props.title === 'Voir plus').props.onPress(); assert.deepEqual(h.loads[0], ['lists:all', true]);
});


function presentation() {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../services/shoppingPresentation.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
    { exports, Date, require: () => ({ localDate: () => '2026-11-19' }) });
  return exports;
}
function summary(list) {
  const jsx = (type, props) => ({ type, props: props ?? {} }), exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../components/lists/ListSummaryRow.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, require(name) {
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    // Platform : ListSummaryRow a une version compacte sur Android ; ici on teste l'affichage d'origine (iOS)
    if (name === 'react-native') return { View: 'View', Text: 'Text', Pressable: 'Pressable', Platform: { OS: 'ios' } };
    if (name.includes('@expo/vector-icons')) return { __esModule: true, default: 'Icon' };
    if (name.endsWith('/recipes')) return { recipeStyles: {}, recipeColors: {} };
    if (name.endsWith('shoppingLists')) return { dateLabel: value => value };
    if (name.endsWith('shoppingPresentation')) return presentation();
    throw new Error(name);
  } });
  let opened = false;
  return { tree: exports.default({ list, onPress: () => { opened = true; } }), opened: () => opened };
}
const listFixture = () => ({ kind: 'products', name: 'Courses', status: 'active', purchase_date: '2026-11-21',
  totals: { item_count: 8, remaining_item_count: 2, budget_known_amount: '42.50', remaining_known_amount: '10.00', unpriced_item_count: 1, estimate_complete: true },
  assignment: { stale: false, scenario: { needs: [{ lines: [{ amount: '42.50' }] }] } }, product_purchases: [] });
test('résumé : montant seul, articles restants et total du budget', () => {
  const list = listFixture(), h = summary(list);
  assert.equal(nodes(h.tree).some(n => n.props.accessibilityLabel === '8 produits au total'), false);
  assert.ok(nodes(h.tree).some(n => n.props.accessibilityLabel === '2 produits restants à acheter'));
  assert.doesNotMatch(text(h.tree), /Total|Sous-total|sans prix|~/); assert.match(text(h.tree), /42,50/);
  assert.doesNotMatch(text(h.tree), /Produits|Articles|En cours/); assert.match(text(h.tree), /42,50/); assert.match(text(h.tree), /\$/);
  assert.equal(nodes(h.tree).some(n => n.props.name === 'currency-usd'), false);
  assert.doesNotMatch(text(h.tree), /10,00|21\/11/);
  h.tree.props.onPress(); assert.equal(h.opened(), true);
});
test('une liste générique ne montre ni prix ni faux zéro, même avec une estimation vide complète', () => {
  const list = listFixture(); list.kind = 'articles'; list.assignment = null;
  list.totals.budget_known_amount = '0';
  assert.equal(presentation().shoppingPriceText(list), null);
  assert.doesNotMatch(text(summary(list).tree), /\$|—|Total|Sous-total/);
});
test('un achat connu conservé contribue au sous-total même si le panier est périmé', () => {
  const list = listFixture(); list.assignment.stale = true; list.totals.estimate_complete = false;
  assert.equal(presentation().shoppingPriceText(list), null);
  list.product_purchases = [{ purchased_units: 1 }];
  assert.equal(presentation().shoppingPriceText(list), '≈ 42,50 $');
  assert.match(text(summary(list).tree), /42,50/);
  assert.doesNotMatch(text(summary(list).tree), /Sous-total|sans prix/);
});
test('un vrai produit gratuit reste distingué de l’absence de choix', () => {
  const list = listFixture(); list.totals.budget_known_amount = '0';
  assert.equal(presentation().shoppingPriceText(list), '0 $');
});
test('les dates de courses ne sont jamais affichées dans le résumé', () => {
  const list = listFixture(); list.purchase_date = '2026-11-16';
  assert.doesNotMatch(text(summary(list).tree), /En retard|16|nov\.|2026/);
  assert.equal(list.status, 'active');
});


test('magasins : dédupliquer les références, distinguer les succursales et conserver les achats passés', () => {
  const list = listFixture();
  const source = (retailer, store_id) => ({ retailer, store_id });
  list.items = [{ id: 'a' }, { id: 'b' }, { id: 'removed', removed: true }];
  list.choices = [{ item_id: 'a', product_id: 'p1' }, { item_id: 'b', product_id: 'p2' }];
  list.assignment.selected_products = { p1: source('maxi', '1'), p2: source('maxi', '1'), orphan: source('metro', '9') };
  list.assignment.scenario.needs = [{ item_ids: ['a'], lines: [{ sale: { raw_source: source('maxi', '1') } }] },
    { item_ids: ['removed'], lines: [{ sale: { raw_source: source('metro', '9') } }] }];
  list.product_purchases = [{ purchased_units: 1, line: { sale: { raw_source: source('maxi', '2') } } },
    { purchased_units: 0, line: { sale: { raw_source: source('superc', '3') } } }];
  assert.equal(presentation().shoppingStoreCount(list), 2);
  assert.equal(nodes(summary(list).tree).some(n => n.props.accessibilityLabel === '2 magasins'), true);
  list.assignment.stale = true; list.assignment.selected_products = {}; list.product_purchases = [];
  assert.equal(presentation().shoppingStoreCount(list), 0);
});

test('montants compacts : entier sans centimes et préfixe ≈ si incomplet', () => {
  const list = listFixture(); list.totals.budget_known_amount = '85.00';
  assert.equal(presentation().shoppingPriceText(list), '85 $');
  list.totals.estimate_complete = false;
  assert.equal(presentation().shoppingPriceText(list), '≈ 85 $');
  list.totals.budget_known_amount = '85.27';
  assert.equal(presentation().shoppingPriceText(list), '≈ 85,27 $');
  list.assignment = null;
  assert.equal(presentation().shoppingPriceText(list), null);
  assert.match(text(summary(list).tree), /- \$/);
});

// React Native Web refuse même une chaîne vide parmi les enfants d’un View.
function assertNoRawText(tree) {
  for (const node of nodes(tree)) {
    if (!['View', 'Pressable', 'Screen'].includes(node.type)) continue;
    const children = [node.props.children].flat(Infinity);
    assert.equal(children.some(child => typeof child === 'string' || typeof child === 'number'), false,
      `Texte brut dans ${node.type}`);
  }
}
for (const empty of [false, true]) {
  test(`listes : aucun texte hors Text, listes ${empty ? 'vides' : 'remplies'}`, () => {
    for (const file of ['app/ListScreen.tsx', 'app/ShoppingAllListsScreen.tsx', 'app/ShoppingHistoryScreen.tsx']) {
      const h = overview({ file, empty });
      assertNoRawText(h.render());
      if (file === 'app/ListScreen.tsx') {
        nodes(h.render()).find(n => n.props.accessibilityLabel === 'Listes favorites').props.onPress();
        assertNoRawText(h.render());
      }
    }
  });
}
test('listes : une erreur affiche toujours le message et permet de réessayer dans chaque section', async () => {
  for (const file of ['app/ListScreen.tsx', 'app/ShoppingAllListsScreen.tsx', 'app/ShoppingHistoryScreen.tsx']) {
    const h = overview({ file, error: 'Serveur indisponible' });
    for (const section of file === 'app/ListScreen.tsx' ? ['recent', 'saved'] : ['recent']) {
      if (section === 'saved') nodes(h.render()).find(n => n.props.accessibilityLabel === 'Listes favorites').props.onPress();
      const tree = h.render();
      assertNoRawText(tree);
      assert.match(text(tree), /Serveur indisponible/);
      await nodes(tree).find(n => n.props.title === 'Réessayer').props.onPress();
    }
    assert.equal(h.loads.length, file === 'app/ListScreen.tsx' ? 2 : 1);
  }
});

test('retour du calendrier : transmettre l’identifiant confirmé pour recharger les récentes sans filtre de période', async () => {
  const h = overview({ refreshListId: 'calendar-created' }); h.render();
  const page = h.calls.find(c => c[1] === 'lists:current');
  assert.equal(page[3], 'calendar-created');
  await page[2](0);
  const request = h.calls.find(c => c[0] === 'lists');
  assert.equal(request[2], 'current'); assert.equal(request[3], undefined);
  assert.equal(request[4], 'alice'); assert.equal(request[5], 5);
});
