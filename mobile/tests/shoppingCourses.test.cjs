const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function harness(file, initialProps = {}) {
  let cursor = 0, props = initialProps;
  const hooks = [], cache = new Map(), commands = [], alerts = [];
  const jsx = (type, props) => ({ type, props: props ?? {} });
  function load(filename) {
    if (cache.has(filename)) return cache.get(filename);
    const exports = {}; cache.set(filename, exports);
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
    }).outputText, { exports, require(name) {
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
      if (name === 'react') return {
        useRef(initial) { const index = cursor++; if (!(index in hooks)) hooks[index] = { current: initial }; return hooks[index]; },
        useEffect(fn, deps) { const index = cursor++; if (!(index in hooks)) hooks[index] = { deps, cleanup: fn() }; },
        useState(initial) {
        const index = cursor++; if (!(index in hooks)) hooks[index] = initial;
        return [hooks[index], value => { hooks[index] = typeof value === 'function' ? value(hooks[index]) : value; }];
      } };
      if (name === 'react-native') return { Text: 'Text', View: 'View', Pressable: 'Pressable', Modal: 'Modal', ScrollView: 'ScrollView', Alert: { alert: (...args) => alerts.push(args) } };
      if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
      if (name.endsWith('/AuthContext')) return { useAuth: () => ({ session: { user: { id: 'alice' } } }) };
      if (name.endsWith('/api')) return { api: async () => ({ items: [{ id: 'ing_riz', name: 'Riz', aliases: [], category: 'Épicerie' }] }) };
      if (name.endsWith('/ProductImage')) return { ProductImage: 'ProductImage' };
      if (name.endsWith('/IngredientPicker')) return { default: 'IngredientPicker', __esModule: true };
      if (name.endsWith('/recipes')) return { RecipeButton: 'RecipeButton', RecipeField: 'RecipeField', recipeStyles: {}, recipeColors: { warning: "#9f2d20", ink: "#192d23" } };
      if (name.endsWith('/RecipeUnitPicker')) return { default: 'RecipeUnitPicker', __esModule: true };
      if (name.endsWith('/ListExclusionAction')) return { default: 'ListExclusionAction', __esModule: true };
      if (name.endsWith('/ListQuickAdd')) return { default: 'ListQuickAdd', __esModule: true };
      if (name.endsWith('/ListProductAlternatives')) return { default: 'ListProductAlternatives', __esModule: true };
      if (name.endsWith('/shoppingLists')) return {
        listsPath: '/api/v1/shopping-lists', quantityLabel: values => values.map(q => `${q.amount} ${q.unit}`).join(' + '), dateLabel: x => x,
        recalculatePricesCommand: (list, options = {}) => ({ key: 'stable-key', path: `/api/v1/shopping-lists/${list.id}/recalculate-prices`, method: 'POST', body: { expected_revision: list.revision, ...options } }),
        listCommand: (path, body, method) => ({ key: 'stable-key', path, body, method }),
      };
      const relative = path.resolve(path.dirname(filename), name);
      const target = ['.ts', '.tsx'].map(extension => relative + extension).find(f => fs.existsSync(f));
      if (target) return load(target);
      throw new Error(name);
    }, console });
    return exports;
  }
  const module = load(path.join(__dirname, '..', file));
  const onCommand = async command => { commands.push(command); return true; };
  return { module, commands, alerts,
    render(next = props) { props = next; cursor = 0; return module.default({ onCommand, ...props }); } };
}
function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}
const contents = tree => nodes(tree).flatMap(n => [].concat(n.props.children ?? [])).filter(v => typeof v === 'string').join(' ');
const button = (h, title) => nodes(h.render()).find(n => n.props.title === title);
const field = (h, label) => nodes(h.render()).find(n => n.props.label === label);
const check = h => nodes(h.render()).find(n => n.props.accessibilityRole === 'checkbox');
function fixture() {
  const item = { id: 'rice', name: 'Riz', ingredient_id: 'ing_riz', category: 'Épicerie', required: [{ amount: '1000', unit: 'g' }],
    owned: [], need_revision: 1, owned_unquantified_need_revision: null, contributions: [], removed: false, coverage_status: 'remaining' };
  const line = { sale: { product_id: 'maxi:1:rice', price_basis: 'package', raw_source: { name: 'Riz 500 g', retailer: 'maxi', store_id: '1', format_raw: '500 g' } },
    sale_units: 2, quantity: '1000', amount: '6.00', estimated_weight: false };
  const list = { id: 'list', revision: 8, status: 'active', items: [item], choices: [], purchases: [], product_purchases: [], warnings: [],
    assignment: { comparison_id: 'proposal', stale: false, scenario: { needs: [{ item_ids: ['rice'], lines: [line] }] } } };
  const row = { comparisonId: 'proposal', itemIds: ['rice'], line, purchasedUnits: 0 };
  return { item, line, list, row };
}
const json = v => JSON.parse(JSON.stringify(v));

test('quantités : virgule, décimaux exacts et grande précision sans flottants', () => {
  const q = harness('components/lists/courseQuantities.ts').module;
  assert.equal(q.positiveAmount(' 0,125 '), '0.125');
  for (const bad of ['0', '-1', '1e3', 'NaN', 'Infinity']) assert.equal(q.positiveAmount(bad), null);
  assert.equal(q.subtractAmount('100000000000000000000.000001', ['100000000000000000000']), '0.000001');
  assert.equal(q.subtractAmount('0.3', ['0.1', '0.2']), '0');
  assert.equal(q.subtractAmount('100.000', ['0.001']), '99.999');
  assert.equal(q.subtractAmount('1', ['2']), '0');
});

test('besoin restant : possession et achats sont soustraits une seule fois ; aucune conversion entre dimensions', () => {
  const q = harness('components/lists/courseQuantities.ts').module;
  const { list, item } = fixture();
  item.owned = [{ amount: '200', unit: 'g' }];
  list.purchases = [{ item_id: 'rice', purchased: true, coverage: [{ amount: '100', unit: 'g' }] }];
  list.product_purchases = [{ allocations: [{ item_id: 'rice', quantity: { amount: '500', unit: 'g' } }] }];
  assert.deepEqual(json(q.remainingQuantities(list, item)), [{ unit: 'g', amount: '200' }]);
  assert.deepEqual(json(q.manualCheckCoverage(item)), { quantities: [{ unit: 'g', amount: '800' }] });
  assert.deepEqual(json(q.manualCheckCoverage({ ...item, required: [] })), { confirms_unquantified: true });
});

test('cocher un produit envoie un état cible et aucun prix ; décocher envoie zéro', async () => {
  const props = fixture();
  const h = harness('components/lists/ProductPurchase.tsx', { ...props, disabled: false });
  await check(h).props.onPress();
  assert.equal(h.commands.length, 1);
  assert.deepEqual(json(h.commands[0]), { key: 'stable-key', path: '/api/v1/shopping-lists/list/product-purchases', method: 'PUT',
    body: { expected_revision: 8, comparison_id: 'proposal', item_id: 'rice', product_id: 'maxi:1:rice', purchased_units: 2 } });
  assert.equal(props.list.revision, 8);
  h.render({ ...props, row: { ...props.row, purchasedUnits: 2 }, disabled: false });
  assert.equal(check(h).props.accessibilityState.checked, true);
  await check(h).props.onPress();
  assert.equal(h.commands[1].body.purchased_units, 0);
});

test('quantité de produit : les achats partiels sont explicites, les fractions de paquets sont refusées', async () => {
  const props = fixture();
  const h = harness('components/lists/ProductPurchase.tsx', { ...props, detailed: true, disabled: false });
  field(h, 'Nombre de paquets achetés').props.onChangeText('0.5');
  button(h, 'Enregistrer la quantité achetée').props.onPress();
  assert.equal(h.commands.length, 0);
  field(h, 'Nombre de paquets achetés').props.onChangeText('1');
  await button(h, 'Enregistrer la quantité achetée').props.onPress();
  assert.equal(h.commands[0].body.purchased_units, 1);
});

test('une proposition périmée bloque un nouvel achat ; un achat historique reste décochable', () => {
  const props = fixture(); props.list.assignment.stale = true;
  const h = harness('components/lists/ProductPurchase.tsx', { ...props, disabled: false });
  assert.equal(check(h).props.disabled, true);
  props.list.product_purchases = [{ comparison_id: 'old', item_ids: ['rice'], line: props.line, purchased_units: 1 }];
  h.render({ ...props, row: { ...props.row, comparisonId: 'old', purchasedUnits: 1 }, disabled: false });
  assert.equal(check(h).props.disabled, false);
  assert.equal(check(h).props.accessibilityState.checked, true);
});

test('filtrer les magasins ne modifie pas la liste et aucun bouton Achetés n’est proposé', () => {
  const { list } = fixture(); list.totals = { remaining_item_count: 1, purchased_item_count: 0 };
  list.totals ??= { remaining_item_count: 1, purchased_item_count: 0 };
  const h = harness('components/lists/ListCourses.tsx', { list, disabled: false });
  button(h, 'Maxi').props.onPress();
  assert.equal(button(h, 'Achetés (0) · Voir'), undefined);
  assert.doesNotMatch(contents(h.render()), /À acheter ·/);
  assert.equal(h.commands.length, 0);
});

test('fiche : déclarer une possession partielle, puis l’annuler, transmet une couverture de cette liste', async () => {
  const { list, item } = fixture(); list.items.push({ ...item, id: 'other', ingredient_id: null });
  const h = harness('components/lists/ListArticleSheet.tsx', { list, item, disabled: false, onClose() {} });
  assert.equal(button(h, 'J’en ai déjà'), undefined);
  button(h, 'Options avancées').props.onPress();
  button(h, 'J’en ai déjà').props.onPress();
  field(h, 'Quantité en g').props.onChangeText('250,5');
  await button(h, 'Enregistrer la quantité déclarée').props.onPress();
  assert.deepEqual(json(h.commands[0].body), { expected_revision: 8, coverage: { quantities: [{ unit: 'g', amount: '250.5' }] } });
  item.owned = [{ unit: 'g', amount: '250.5' }]; h.render({ list, item, disabled: false });
  await button(h, 'Annuler la possession').props.onPress();
  assert.deepEqual(json(h.commands[1].body), { expected_revision: 8, coverage: {} });
});

test('fiche : un nouveau besoin sans quantité ne réutilise pas une ancienne confirmation', async () => {
  const { list, item } = fixture(); list.items.push({ ...item, id: 'other', ingredient_id: null }); item.required = []; item.need_revision = 2;
  const h = harness('components/lists/ListArticleSheet.tsx', { list, item, disabled: false });
  assert.equal(button(h, 'J’en ai déjà'), undefined);
  button(h, 'Options avancées').props.onPress();
  button(h, 'J’en ai déjà').props.onPress();
  await button(h, 'Confirmer pour ce besoin sans quantité').props.onPress();
  assert.deepEqual(json(h.commands[0].body), { expected_revision: 8, coverage: { confirms_unquantified: true } });
});

test('fiche article : édition séparée du nom et de la quantité, retrait confirmé restaurable', async () => {
  const { list, item } = fixture(); list.kind = 'articles';
  const h = harness('components/lists/ListArticleSheet.tsx', { list, item, disabled: false, commandError: 'La liste a changé.', onClose() {} });
  assert.ok(nodes(h.render()).find(n => n.props.accessibilityRole === 'alert'));
  assert.equal(button(h, 'Modifier le besoin'), undefined); assert.equal(button(h, 'Options avancées'), undefined);
  button(h, 'Modifier le nom').props.onPress(); field(h, 'Nom de l’item').props.onChangeText('Riz complet');
  button(h, 'Enregistrer le nom').props.onPress(); await flush();
  assert.deepEqual(json(h.commands[0].body), { expected_revision: 8, name: 'Riz complet' });
  button(h, 'Définir la quantité').props.onPress(); field(h, 'Quantité').props.onChangeText('1500');
  await button(h, 'Enregistrer la quantité').props.onPress(); await flush();
  assert.deepEqual(json(h.commands[1].body), { expected_revision: 8, quantity: { amount: '1500', unit: 'g' } });
  button(h, 'Retirer de la liste').props.onPress(); assert.equal(h.commands.length, 2);
  assert.equal(button(h, 'Confirmer le retrait').props.style.backgroundColor, '#9f2d20');
  button(h, 'Confirmer le retrait').props.onPress(); await flush(); assert.equal(h.commands.length, 3);
  assert.deepEqual(json(h.commands[2].body), { expected_revision: 8, removed: true });
});

test('les achats affichés proviennent uniquement de l’état confirmé par le serveur', () => {
  const { list } = fixture();
  const module = harness('components/lists/ProductPurchase.tsx').module;
  const before = json(list);
  const row = module.productRows(list)[0];
  const h = harness('components/lists/ProductPurchase.tsx', { list, row, disabled: false });
  assert.doesNotMatch(check(h).props.accessibilityLabel, /synchronisation|en attente/);
  assert.deepEqual(json(list), before);
});

test('un achat au prix direct affiche un nombre de produits et conserve la commande de coche', async () => {
  const { list, row } = fixture();
  row.line.pricing_method = 'direct'; row.line.direct_increment = { amount: '500', unit: 'g' };
  row.line.sale.price_basis = 'unknown';
  const h = harness('components/lists/ProductPurchase.tsx', { list, row, disabled: false, detailed: true });
  assert.ok(field(h, 'Nombre de produits achetés'));
  assert.equal(field(h, 'Nombre de pas de vente achetés'), undefined);
  await check(h).props.onPress();
  assert.equal(h.commands[0].body.purchased_units, 2);
});

const flush = () => new Promise(setImmediate);
const editorFixture = () => { const f = fixture(); f.list.kind = 'articles'; f.list.totals = { item_count: 1 }; return f; };
test('édition des articles : un ajout envoie nom et quantité et conserve les achats existants', async () => {
  const { list } = editorFixture();
  const h = harness('components/lists/ListItemsEditor.tsx', { list, disabled: false, onDone() {} });
  field(h, 'Item').props.onChangeText('Pain');
  field(h, 'Quantité (facultative)').props.onChangeText('2');
  nodes(h.render()).find(n => n.type === 'RecipeUnitPicker').props.onChange('unit');
  button(h, 'Ajouter à la liste').props.onPress(); await flush();
  assert.equal(h.commands[0].path, '/api/v1/shopping-lists/list/items');
  assert.deepEqual(json(h.commands[0].body), { expected_revision: 8, name: 'Pain', quantity: { amount: '2', unit: 'unit' } });
  assert.equal(field(h, 'Item').props.value, '');
  assert.equal(list.items.length, 1);
});
test('édition des articles : une quantité invalide ne déclenche pas d’ajout', async () => {
  const { list } = editorFixture();
  const h = harness('components/lists/ListItemsEditor.tsx', { list, disabled: false, onDone() {} });
  field(h, 'Item').props.onChangeText('Pain'); field(h, 'Quantité (facultative)').props.onChangeText('-1');
  button(h, 'Ajouter à la liste').props.onPress(); await flush();
  assert.equal(h.commands.length, 0);
  assert.ok(nodes(h.render()).some(n => n.props.accessibilityRole === 'alert'));
});
test('édition des articles : suppression confirmée et restauration envoient les états explicites', async () => {
  const { list } = editorFixture();
  const h = harness('components/lists/ListItemsEditor.tsx', { list, disabled: false, onDone() {} });
  button(h, 'Supprimer Riz').props.onPress();
  assert.equal(h.commands.length, 0); assert.equal(h.alerts[0][2][0].text, 'Annuler');
  h.alerts[0][2][1].onPress(); await flush();
  assert.deepEqual(json(h.commands[0].body), { expected_revision: 8, removed: true });
  assert.equal(h.commands[0].method, 'PATCH');
  list.items[0].removed = true;
  await button(h, 'Restaurer Riz').props.onPress();
  assert.deepEqual(json(h.commands[1].body), { expected_revision: 8, removed: false });
});
test('édition des articles : choisir un ingrédient existant demande comment gérer le doublon', async () => {
  const { list } = editorFixture();
  const h = harness('components/lists/ListItemsEditor.tsx', { list, disabled: false, onDone() {} });
  button(h, 'Choisir dans le catalogue').props.onPress(); await flush();
  nodes(h.render()).find(n => n.type === 'IngredientPicker').props.onSelect('ing_riz');
  button(h, 'Ajouter à la liste').props.onPress();
  assert.equal(h.commands.length, 0);
  h.alerts[0][2][2].onPress(); await flush();
  assert.equal(h.commands[0].body.ingredient_id, 'ing_riz');
  assert.equal(h.commands[0].body.merge, 'separate');
});
test('édition des articles : un ajout refusé garde les champs pour la correction', async () => {
  const { list } = editorFixture();
  const h = harness('components/lists/ListItemsEditor.tsx', { list, disabled: false, onCommand: async () => false, onDone() {} });
  field(h, 'Item').props.onChangeText('Pain');
  button(h, 'Ajouter à la liste').props.onPress(); await flush();
  assert.equal(field(h, 'Item').props.value, 'Pain');
});

test('la liste affiche les produits et prix sauvegardés sans calcul ou commande préalable', () => {
  const { list } = fixture(); list.totals = { remaining_item_count: 1, purchased_item_count: 0 };
  list.totals ??= { remaining_item_count: 1, purchased_item_count: 0 };
  const h = harness('components/lists/ListCourses.tsx', { list, disabled: false });
  const product = nodes(h.render()).find(n => n.props.row?.line?.sale.product_id === 'maxi:1:rice');
  assert.ok(product); assert.equal(product.props.row.line.amount, '6.00');
  assert.equal(h.commands.length, 0);
  assert.equal(button(h, 'Comparer les magasins'), undefined);
  assert.equal(button(h, 'Comparer les achats'), undefined);
});

test('les montants affichés distinguent le reste à acheter du coût des achats conservés', () => {
  const { list, row } = fixture();
  row.purchasedUnits = 1; row.purchasedAmount = '3.00'; row.purchasedQuantity = '500';
  const h = harness('components/lists/ProductPurchase.tsx', { list, row, disabled: false, display: 'remaining' });
  const contents = tree => nodes(tree).flatMap(n => [].concat(n.props.children ?? [])).filter(v => typeof v === 'string' || typeof v === 'number').join(' ');
  assert.match(contents(h.render()), /1\s+produit/); assert.match(contents(h.render()), /3,00/); assert.doesNotMatch(contents(h.render()), /6,00/);
  row.comparisonId = 'old';
  assert.match(contents(h.render({ list, row, disabled: false, display: 'purchased' })), /3,00/);
});
test('les achats enregistrés restent visibles avec leurs prix sauvegardés', () => {
  const { list, line } = fixture();
  list.product_purchases = [{ comparison_id: 'old', item_ids: ['rice'], line, purchased_units: 1, purchased_quantity: '500', estimated_amount: '3.00', allocations: [{ item_id: 'rice', quantity: { amount: '500', unit: 'g' } }] }];
  list.totals ??= { remaining_item_count: 1, purchased_item_count: 0 };
  const h = harness('components/lists/ListCourses.tsx', { list, disabled: false });
  const old = nodes(h.render()).find(n => n.props.row?.comparisonId === 'old');
  assert.ok(old); assert.equal(old.props.display, 'purchased'); assert.equal(old.props.row.purchasedAmount, '3.00');
});


test('les articles retirés restent restaurables depuis les courses sans bouton Modifier', async () => {
  const { list } = fixture(); list.kind = 'articles'; list.totals = { item_count: 1, remaining_item_count: 1 }; list.items.push({ ...list.items[0], id: 'removed', name: 'Pain', removed: true });
  const h = harness('components/lists/ListCourses.tsx', { list, disabled: false });
  assert.equal(button(h, 'Restaurer Pain'), undefined);
  button(h, 'Items retirés (1)').props.onPress();
  await button(h, 'Restaurer Pain').props.onPress();
  assert.deepEqual(json(h.commands[0].body), { expected_revision: 8, removed: false });
  assert.equal(h.commands[0].path, '/api/v1/shopping-lists/list/items/removed');
});


test('fiche produit : quatre actions, nom du catalogue et aucune édition ou actualisation', () => {
  const { list, item } = fixture(); list.kind = 'products';
  const h = harness('components/lists/ListArticleSheet.tsx', { list, item, disabled: false });
  for (const title of ['Choisir dans un autre magasin', 'J’en ai déjà', 'Retirer de la liste']) assert.ok(button(h, title));
  assert.ok(nodes(h.render()).find(n => n.type === 'ListExclusionAction' && typeof n.props.onExcluded === 'function'));
  for (const title of ['Fermer la fiche', 'Modifier le besoin', 'Actualiser les prix', 'Options avancées', 'Choisir un produit']) assert.equal(button(h, title), undefined);
  button(h, 'Choisir dans un autre magasin').props.onPress();
  assert.equal(nodes(h.render()).find(n => n.type === 'ListProductAlternatives').props.otherStoresOnly, true);
});

test('fiche produit : J’en ai déjà est annulable et retire uniquement après confirmation serveur', async () => {
  const { list, item } = fixture(); list.kind = 'products'; let closed = 0;
  const h = harness('components/lists/ListArticleSheet.tsx', { list, item, disabled: false, onClose() { closed++; } });
  button(h, 'J’en ai déjà').props.onPress();
  assert.equal(h.commands.length, 0); button(h, 'Annuler').props.onPress();
  assert.equal(button(h, 'Confirmer le retrait'), undefined);
  button(h, 'J’en ai déjà').props.onPress(); button(h, 'Confirmer le retrait').props.onPress(); await flush();
  assert.equal(h.commands[0].path, '/api/v1/shopping-lists/list/items/rice');
  assert.deepEqual(json(h.commands[0].body), { expected_revision: 8, removed: true, refresh_prices: true });
  assert.equal(closed, 1); assert.equal(item.removed, false);
});

test('fiche produit : un refus de retrait garde la fiche et les achats inchangés', async () => {
  const { list, item } = fixture(); list.kind = 'products'; let closed = 0;
  const before = json(list);
  const h = harness('components/lists/ListArticleSheet.tsx', { list, item, disabled: false,
    onCommand: async () => false, onClose() { closed++; } });
  button(h, 'J’en ai déjà').props.onPress(); button(h, 'Confirmer le retrait').props.onPress(); await flush();
  assert.equal(closed, 0); assert.deepEqual(json(list), before);
});


test('quantité produit : seuls les entiers sont envoyés, sans prix ni unité de masse', async () => {
  const { list, item } = fixture(); list.kind = 'products';
  const h = harness('components/lists/ListArticleSheet.tsx', { list, item, disabled: false });
  button(h, 'Définir la quantité').props.onPress();
  assert.equal(nodes(h.render()).some(n => n.type === 'RecipeUnitPicker'), false);
  field(h, 'Nombre de produits').props.onChangeText('1,5');
  button(h, 'Enregistrer la quantité').props.onPress(); await flush(); assert.equal(h.commands.length, 0);
  field(h, 'Nombre de produits').props.onChangeText('3');
  button(h, 'Enregistrer la quantité').props.onPress(); await flush();
  assert.deepEqual(json(h.commands[0].body), { expected_revision: 8, product_units: 3, refresh_prices: true });
});

test('fiche article : J’en ai déjà et exclusion retirent avec la même logique que les produits', async () => {
  const { list, item } = fixture(); list.kind = 'articles'; let closed = 0;
  const h = harness('components/lists/ListArticleSheet.tsx', { list, item, disabled: false, onClose() { closed++; } });
  for (const title of ['Modifier le nom', 'Définir la quantité', 'J’en ai déjà', 'Retirer de la liste']) assert.ok(button(h, title));
  const exclusion = nodes(h.render()).find(n => n.type === 'ListExclusionAction');
  assert.equal(exclusion.props.itemLabel, 'article'); assert.equal(typeof exclusion.props.onExcluded, 'function');
  button(h, 'J’en ai déjà').props.onPress(); assert.equal(h.commands.length, 0);
  button(h, 'Confirmer le retrait').props.onPress(); await flush();
  assert.deepEqual(json(h.commands[0].body), { expected_revision: 8, removed: true }); assert.equal(closed, 1);
});


for (const kind of ['products', undefined]) {
  test(`liste produits ${kind ?? 'historique'} : pas de répétition des ingrédients quantifiés sous les produits`, () => {
    const { list, item } = fixture(); list.kind = kind;
    list.totals = { remaining_item_count: 1, purchased_item_count: 0 };
    const before = json(list);
    const h = harness('components/lists/ListCourses.tsx', { list, disabled: false });
    const tree = nodes(h.render());
    assert.equal(tree.some(n => n.props.accessibilityLabel === `Vérifier le complément de ${item.name}`), false);
    assert.ok(tree.some(n => typeof n.type === 'function' && n.props.row?.line.sale.product_id === 'maxi:1:rice'));
    assert.equal(button(h, 'Achetés (0) · Voir'), undefined);
    assert.deepEqual(json(list), before);
  });
}

test('besoin calendrier sans produit : prix inconnu visible et achat manuel sans montant', async () => {
  const { list, item } = fixture(); list.kind = 'products'; list.assignment.scenario.needs[0].lines = [];
  const h = harness('components/lists/ShoppingListItemRow.tsx', { list, item, disabled: false, onOpen() {} });
  assert.ok(nodes(h.render()).some(n => n.props.accessibilityLabel === 'Prix inconnu' && n.props.children === '- $'));
  check(h).props.onPress(); await flush();
  assert.equal(h.commands[0].path, '/api/v1/shopping-lists/list/items/rice/manual-purchase');
  assert.deepEqual(json(h.commands[0].body.coverage), { quantities: [{ amount: '1000', unit: 'g' }] });
  assert.equal('amount' in h.commands[0].body, false);
});

test('besoin calendrier sans produit : modifier sa quantité en unités d’ingrédient et recalculer', async () => {
  const { list, item } = fixture(); list.kind = 'products'; list.assignment.scenario.needs[0].lines = [];
  const h = harness('components/lists/ListArticleSheet.tsx', { list, item, disabled: false, onClose() {} });
  button(h, 'Définir la quantité').props.onPress();
  assert.equal(field(h, 'Quantité').props.value, '1000');
  field(h, 'Quantité').props.onChangeText('750');
  button(h, 'Enregistrer la quantité').props.onPress(); await flush();
  assert.deepEqual(json(h.commands[0].body), { expected_revision: 8, quantity: { amount: '750', unit: 'g' }, refresh_prices: true });
});


test('les produits achetés restent dans leur rayon avec le montant sauvegardé', () => {
  const { list, line, item } = fixture(); list.kind = 'products';
  item.coverage_status = 'purchased';
  list.product_purchases = [{ comparison_id: 'proposal', item_ids: ['rice'], line, purchased_units: 2,
    purchased_quantity: '1000', estimated_amount: '6.00', allocations: [] }];
  const h = harness('components/lists/ListCourses.tsx', { list, disabled: false });
  const rows = nodes(h.render()).filter(n => n.props.row);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].props.display, 'purchased');
  assert.equal(rows[0].props.row.purchasedAmount, '6.00');
  assert.match(contents(h.render()), /Épicerie/);
  assert.equal(button(h, 'Achetés (1) · Voir'), undefined);
});

test('la coche barre le nom en rouge immédiatement et un échec restaure le nom', async () => {
  const props = fixture(); let finish;
  const h = harness('components/lists/ProductPurchase.tsx', { ...props, disabled: false,
    onCommand: () => new Promise(resolve => { finish = resolve; }) });
  const name = () => nodes(h.render()).find(n => n.type === 'Text' && n.props.children === 'Riz 500 g');
  check(h).props.onPress();
  assert.equal(check(h).props.accessibilityState.checked, true);
  assert.ok(name().props.style.some(style => style?.textDecorationLine === 'line-through' && style.color === '#9f2d20'));
  finish(false); await new Promise(setImmediate);
  assert.equal(check(h).props.accessibilityState.checked, false);
  assert.equal(name().props.style.some(style => style?.textDecorationLine === 'line-through'), false);
});

test('un produit sans prix acheté reste visible et son nom est barré en rouge', () => {
  const { list, item } = fixture(); list.kind = 'products'; list.assignment = null; item.coverage_status = 'purchased';
  const h = harness('components/lists/ListCourses.tsx', { list, disabled: false });
  assert.equal(nodes(h.render()).filter(n => n.props.item?.id === item.id).length, 1);
  const row = harness('components/lists/ShoppingListItemRow.tsx', { list, item, disabled: false, onOpen() {} });
  assert.equal(check(row).props.accessibilityState.checked, true);
  assert.ok(nodes(row.render()).some(n => Array.isArray(n.props.style) && n.props.style.some(style => style?.textDecorationLine === 'line-through' && style.color === '#9f2d20')));
});


test('les filtres magasins sont dans une rangée défilante sans retour à la ligne', () => {
  const { list } = fixture();
  const h = harness('components/lists/ListCourses.tsx', { list, disabled: false });
  const strip = nodes(h.render()).find(n => n.type === 'ScrollView' && n.props.horizontal);
  assert.ok(strip); assert.equal(strip.props.showsHorizontalScrollIndicator, false);
  assert.equal(strip.props.contentContainerStyle.flexWrap, undefined);
  assert.equal(button(h, 'Tous les magasins').props.accessibilityState.selected, true);
  button(h, 'Maxi').props.onPress();
  assert.equal(button(h, 'Maxi').props.accessibilityState.selected, true);
});

test('un retrait en attente conserve la ligne et ses achats jusqu’à confirmation', () => {
  const { list, line } = fixture();
  list.product_purchases = [{ comparison_id: 'proposal', item_ids: ['rice'], line, purchased_units: 2, purchased_quantity: '1000', estimated_amount: '6.00' }];
  const h = harness('components/lists/ListCourses.tsx', { list, disabled: true, pendingChanges: [{ intent: { method: 'PATCH', path: '/api/v1/shopping-lists/list/items/rice', body: { removed: true } } }] });
  assert.equal(nodes(h.render()).some(n => n.props.row?.itemIds.includes('rice')), true);
  assert.equal(list.product_purchases[0].estimated_amount, '6.00');
});

for (const kind of ['articles', 'products']) test(`liste manuelle ${kind} : pas de possession ni d’exclusion, retrait rouge avec confirmation`, () => {
  const { list, item } = fixture(); list.source = 'manual'; list.kind = kind;
  const h = harness('components/lists/ListArticleSheet.tsx', { list, item, disabled: false, onClose() {} });
  assert.equal(button(h, 'J’en ai déjà'), undefined);
  assert.equal(button(h, 'Ne plus suggérer'), undefined);
  assert.equal(nodes(h.render()).some(node => node.type === 'ListExclusionAction'), false);
  assert.equal(button(h, 'Retirer de la liste').props.textStyle.color, '#9f2d20');
  button(h, 'Retirer de la liste').props.onPress();
  assert.equal(h.commands.length, 0);
  assert.equal(button(h, 'Confirmer le retrait').props.style.backgroundColor, '#9f2d20');
  assert.ok(nodes(h.render()).some(node => node.props.accessibilityViewIsModal));
  button(h, 'Annuler').props.onPress();
  assert.equal(h.commands.length, 0); assert.equal(button(h, 'Confirmer le retrait'), undefined);
});

test('le retrait confirmé attend le serveur et un refus conserve la ligne', async () => {
  const { list, item } = fixture(); list.source = 'manual'; list.kind = 'products';
  let finish, closed = 0;
  const h = harness('components/lists/ListArticleSheet.tsx', { list, item, disabled: false, onClose() { closed++; },
    onCommand: () => new Promise(resolve => { finish = resolve; }) });
  button(h, 'Retirer de la liste').props.onPress(); button(h, 'Confirmer le retrait').props.onPress();
  assert.equal(item.removed, false); assert.equal(closed, 0);
  assert.equal(button(h, 'Confirmer le retrait').props.disabled, true);
  finish(false); await flush(); assert.equal(item.removed, false); assert.equal(closed, 0);
});

test('les coches en attente restent affichées sans bloquer les autres items et un refus restaure la coche', () => {
  const { list, item } = fixture(); list.kind = 'articles'; list.source = 'manual'; list.assignment = null;
  list.items.push({ ...item, id: 'bread', name: 'Pain' });
  const entry = { intent: { key: 'check', method: 'PUT', path: '/api/v1/shopping-lists/list/items/rice/manual-purchase', body: { purchased: true } } };
  const h = harness('components/lists/ListCourses.tsx', { list, disabled: true, purchaseDisabled: false, pendingChanges: [entry] });
  const row = id => nodes(h.render()).find(node => node.props.item?.id === id);
  assert.equal(row('rice').props.pendingChecked, true);
  assert.equal(row('bread').props.pendingChecked, undefined); assert.equal(row('bread').props.disabled, false);
  assert.equal(item.coverage_status, 'remaining');
  entry.rejected = true; assert.equal(row('rice').props.pendingChecked, undefined);
});

test('le cochage produit pending conserve la distinction entre achat partiel et complet', () => {
  const { list } = fixture();
  const entry = { intent: { method: 'PUT', path: '/api/v1/shopping-lists/list/product-purchases', body: {
    comparison_id: 'proposal', item_id: 'rice', product_id: 'maxi:1:rice', purchased_units: 2 } } };
  const h = harness('components/lists/ListCourses.tsx', { list, disabled: true, purchaseDisabled: false, pendingChanges: [entry] });
  const row = () => nodes(h.render()).find(node => node.props.row);
  assert.equal(row().props.pendingChecked, true);
  entry.intent.body.purchased_units = 1; assert.equal(row().props.pendingChecked, false);
  assert.equal(row().props.disabled, false);
});

test('un ajout apparaît immédiatement comme ligne en cours sans inventer de produit ou de prix', () => {
  const { list } = fixture();
  const h = harness('components/lists/ListCourses.tsx', { list, disabled: true, pendingChanges: [{ intent: {
    key: 'add', method: 'POST', path: '/api/v1/shopping-lists/list/items', body: { name: 'Saumon' } } }] });
  assert.match(contents(h.render()), /Saumon/); assert.match(contents(h.render()), /Ajout en cours/);
  assert.equal(list.items.length, 1);
});

test('rayons : œufs et produits laitiers regroupés avec et sans produits chiffrés', () => {
  for (const products of [true, false]) {
    const { list, item, line } = fixture();
    list.kind = products ? 'products' : 'articles';
    list.items = [{ ...item, id: 'eggs', category: 'Œufs' }, { ...item, id: 'butter', category: 'Produits laitiers' }];
    list.assignment = products ? { ...list.assignment, scenario: { needs: list.items.map(i => ({ item_ids: [i.id], lines: [{ ...line, sale: { ...line.sale, product_id: i.id } }] })) } } : null;
    const h = harness('components/lists/ListCourses.tsx', { list, disabled: false });
    const all = nodes(h.render());
    const titles = all.filter(n => n.type === 'Text' && typeof n.props.children === 'string' && n.props.children === 'Produits laitiers et œufs');
    assert.equal(products ? titles.length : (contents(h.render()).match(/Produits laitiers et œufs/g) ?? []).length, 1);
    assert.equal(all.filter(n => products ? !!n.props.row : !!n.props.item).length, 2);
  }
});

test('catégories produits : anciens identifiants et libellés convergent sans changer les autres rayons', () => {
  const c = harness('services/productCategories.ts').module;
  for (const label of ['Œufs', 'Oeufs', 'Produits laitiers', ' Produits laitiers et œufs ']) assert.equal(c.productCategoryName(label), 'Produits laitiers et œufs');
  assert.equal(c.productCategoryName('Poissons'), 'Poissons');
  assert.equal(c.productCategoryName(null), 'Autres');
  assert.equal(c.productCategoryId(6), 5); assert.equal(c.productCategoryId(5), 5);
  assert.equal(c.productCategoryId(7), 7); assert.equal(c.productCategoryId(null), null);
});
