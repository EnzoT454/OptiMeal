const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const presentation = require('./helpers/loadShoppingPresentation.cjs')();

// os : 'ios' (par défaut, l'affichage d'origine) ou 'android' (HomeListCard et ListSummaryRow
// ont une version plus compacte sur Android, choisie avec Platform.OS).
function render(file, list, os = 'ios') {
  const exports = {}, jsx = (type, props) => ({ type, props });
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../components/lists', file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, require(name) {
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === 'react-native') return { View: 'View', Text: 'Text', Pressable: 'Pressable', Platform: { OS: os } };
    if (name.includes('@expo/vector-icons')) return { __esModule: true, default: 'Icon' };
    if (name.endsWith('shoppingPresentation')) return presentation;
    if (name.endsWith('/recipes')) return { recipeColors: { green: '#216b48', ink: '#192d23', light: '#edf5ec' }, recipeStyles: {} };
    throw new Error(name);
  } });
  return exports.default({ list, compact: true, width: 300, onPress() {} });
}
function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  return Array.isArray(tree) ? tree.flatMap(nodes) : [tree, ...nodes(tree.props.children)];
}
const style = value => Object.assign({}, ...[value].flat(Infinity).filter(v => v && typeof v === 'object'));
const money = tree => nodes(tree).find(n => n.type === 'Text' && typeof n.props.children === 'string' && n.props.children.includes('$'));
function fixture(complete = true) {
  return { kind: 'products', id: 'list', name: 'Courses', status: 'active',
    totals: { remaining_item_count: 3, budget_known_amount: '42.50', unpriced_item_count: complete ? 0 : 2, estimate_complete: complete },
    items: [{ id: 'rice' }], choices: [], product_purchases: [],
    assignment: { stale: false, scenario: { needs: [{ item_ids: ['rice'], lines: [{ sale: { raw_source: { retailer: 'maxi', store_id: '1' } } }] }] } } };
}

// Les règles du prix (couleur, italique, « - $ », « 0 $ ») sont les mêmes sur iOS et sur Android.
const CAS = [
  ...['ListSummaryRow.tsx', 'ShoppingPriceSummary.tsx', 'HomeListCard.tsx'].map(file => ({ file, os: 'ios' })),
  ...['ListSummaryRow.tsx', 'HomeListCard.tsx'].map(file => ({ file, os: 'android' })),
];
for (const { file, os } of CAS) {
  const r = (f, list) => render(f, list, os);
  test(`${file} (${os}) : total complet normal, sous-total brun italique et aucun ~`, () => {
    const full = money(r(file, fixture(true))), partialTree = r(file, fixture(false)), partial = money(partialTree);
    assert.equal(full.props.children, '42,50 $'); assert.equal(partial.props.children, '42,50 $');
    assert.equal(style(full.props.style).fontFamily, 'DMSans_700Bold');
    assert.notEqual(style(full.props.style).color, '#655020');
    assert.equal(style(partial.props.style).fontFamily, 'DMSans_700Bold_Italic');
    assert.equal(style(partial.props.style).color, '#655020');
    assert.match(JSON.stringify(partialTree), /Sous-total connu/);
  });
  test(`${file} (${os}) : aucun prix connu reste - $ en brun italique, un vrai zéro reste normal`, () => {
    const unknown = fixture(false); unknown.assignment.scenario.needs[0].lines = [];
    const price = money(r(file, unknown));
    assert.equal(price.props.children, '- $');
    assert.equal(style(price.props.style).color, '#655020');
    assert.equal(style(price.props.style).fontFamily, 'DMSans_700Bold_Italic');
    const free = fixture(true); free.totals.budget_known_amount = '0.00';
    assert.equal(money(r(file, free)).props.children, '0 $');
    assert.equal(style(money(r(file, free)).props.style).fontFamily, 'DMSans_700Bold');
  });
}

// iOS : l'affichage d'origine (une ligne pour les produits, une pour les magasins, puis « sans prix »)
test('Accueil : sans prix sous les magasins uniquement pour un total incomplet de produits', () => {
  const partial = nodes(render('HomeListCard.tsx', fixture(false)));
  const store = partial.findIndex(n => n.props.name === 'store-outline');
  const unknown = partial.findIndex(n => n.props.name === 'help-circle-outline');
  assert.ok(store >= 0 && unknown > store);
  assert.ok(partial.some(n => n.props.children === '2 sans prix'));
  assert.equal(nodes(render('HomeListCard.tsx', fixture(true))).some(n => n.props.name === 'help-circle-outline'), false);
  const items = fixture(false); items.kind = 'articles';
  assert.equal(nodes(render('HomeListCard.tsx', items)).some(n => n.props.name === 'help-circle-outline'), false);
  assert.equal(money(render('HomeListCard.tsx', items)), undefined);
});

// Android : produits et magasins sur une seule ligne, « sans prix » reste affiché pour un total incomplet
test('Accueil (android) : une seule ligne produits · magasins, et « sans prix » si le total est incomplet', () => {
  const partial = nodes(render('HomeListCard.tsx', fixture(false), 'android'));
  assert.ok(partial.some(n => n.type === 'Text' && [n.props.children].flat().join('').includes('magasin')));
  assert.ok(partial.some(n => n.props.children === '2 sans prix'));
  assert.equal(nodes(render('HomeListCard.tsx', fixture(true), 'android')).some(n => n.props.name === 'help-circle-outline'), false);
});

test('Accueil et récentes : mêmes couleurs bleues pour Produits et vertes pour Items', () => {
  for (const file of ['ListSummaryRow.tsx', 'HomeListCard.tsx']) {
    const products = nodes(render(file, fixture(true)));
    assert.equal(products.find(n => n.props.name === 'cart-outline').props.color, '#315b86');
    assert.equal(products.find(n => n.props.name === 'store-outline').props.color, '#315b86');
    assert.ok(products.some(n => style(n.props.style).backgroundColor === '#edf3fa'));
    const items = fixture(); items.kind = 'articles';
    assert.equal(nodes(render(file, items)).find(n => n.props.name === 'format-list-bulleted').props.color, '#216b48');
  }
});