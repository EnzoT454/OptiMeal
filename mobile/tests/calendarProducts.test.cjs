const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const flush = () => new Promise(setImmediate);
const source = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
function loadHelper() {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source('services/shoppingCalendarProducts.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports, Date, JSON });
  return exports;
}
const helpers = loadHelper();
const period = { start_date: '2026-11-16', end_date: '2026-11-22' };
const article = (id = 'calendar-rice', ingredient_id = 'rice') => ({ id, ingredient_id, name: ingredient_id, required: [{ amount: '300', unit: 'g' }], contributions: [], category: 'Épicerie', removed: false });
const need = (retailer, id = 'temporary-rice', ingredient_id = 'rice') => ({ item_ids: [id], ingredient_id, name: ingredient_id, amount: '3.00',
  lines: [{ amount: '3.00', sale_units: 1, sale: { product_id: `${retailer}:rice`, raw_source: { retailer } } }] });
function quote(partial = false) {
  return { fingerprint: partial ? 'partial-fingerprint' : 'full-fingerprint', scenarios: ['cheapest', 'maxi', 'metro', 'superc'].map(scenario => ({
    scenario, complete: !partial, known_amount: '3.00', store_count: 1,
    needs: [need(scenario === 'cheapest' ? 'maxi' : scenario), ...(partial ? [{ item_ids: ['temporary-milk'], ingredient_id: 'milk', name: 'milk', amount: null, lines: [] }] : [])],
  })) };
}
function harness(options = {}) {
  const hooks = [], effects = [], reads = [], commands = [], opened = [];
  let cursor = 0, sequence = 0, props = { period, onOpen: id => opened.push(id) };
  const auth = { session: { user: { id: 'alice' } } };
  const jsx = (type, props) => ({ type, props: props ?? {} });
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source('components/EpicerieSemaine.tsx'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    exports, Date, JSON, Map, Set, Error,
    require(name) {
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'Fragment' };
      if (name === 'react') return {
        useState(initial) { const i = cursor++; hooks[i] ??= { value: typeof initial === 'function' ? initial() : initial }; return [hooks[i].value, value => { hooks[i].value = typeof value === 'function' ? value(hooks[i].value) : value; }]; },
        useRef(current) { const i = cursor++; return hooks[i] ??= { current }; },
        useEffect(fn, deps) { const i = cursor++; if (!hooks[i] || deps.some((v, n) => v !== hooks[i].deps[n])) { const old = hooks[i]; hooks[i] = { deps }; effects.push(() => { old?.cleanup?.(); hooks[i].cleanup = fn(); }); } },
      };
      if (name === 'react-native') return { ActivityIndicator: 'Spinner', Modal: 'Modal', Pressable: 'Pressable', ScrollView: 'ScrollView', useWindowDimensions: () => ({ width: options.width ?? 430, fontScale: options.fontScale ?? 1 }), Text: 'Text', View: 'View', StyleSheet: { create: v => v } };
      if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
      if (name.endsWith('/ProductImage')) return { ProductImage: 'ProductImage' };
      if (name.endsWith('shoppingPresentation')) return require('./helpers/loadShoppingPresentation.cjs')();
      if (name.includes('MaterialCommunityIcons')) return { __esModule: true, default: 'Icon' };
      if (name.endsWith('AuthContext')) return { useAuth: () => auth };
      if (name.endsWith('/recipes')) return { RecipeButton: 'Button', RecipeScreen: 'Screen', recipeColors: {} };
      if (name.endsWith('/promos')) return { storeName: v => v };
      if (name.endsWith('productCategories')) {
        const result = {};
        vm.runInNewContext(ts.transpileModule(source('services/productCategories.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: result });
        return result;
      }
      if (name.endsWith('shoppingCalendarProducts')) return helpers;
      if (name.endsWith('useListCommand')) return { useListCommand: () => ({ ready: true, busy: false, locked: !!options.pending, pending: options.pending ?? null, error: options.error ?? '',
        run: async intent => { commands.push(intent); return options.send ? options.send(intent) : { id: 'created-list' }; } }) };
      if (name.endsWith('shoppingLists')) return {
        fetchLists: async (...args) => { reads.push(['lists', ...args]); return options.lists ? options.lists(...args) : { items: [], total: 0 }; },
        listsPath: '/api/v1/shopping-lists', localDate: () => '2026-11-19', quantityLabel: () => '300 g',
        listCommand: (path, body) => ({ path, body, method: 'POST', key: `key-${++sequence}` }),
        previewCalendar: async (body, user) => { reads.push(['calendar', body, user]); return options.preview ? options.preview(body, user) : {
          items: [article(), ...(options.partial ? [article('calendar-milk', 'milk')] : [])], excluded_meals: options.excludedMeals ?? [], purchase_date: body.purchase_date, preview_fingerprint: 'calendar-fingerprint' }; },
        previewCreationPrices: async (body, user) => { reads.push(['prices', body, user]); return options.prices ? options.prices(body, user) : quote(options.partial && body.items.length > 1); },
      };
      throw new Error(name);
    },
  });
  function render(next) { if (next) props = { ...props, ...next }; cursor = 0; const tree = exports.default(props); while (effects.length) effects.shift()(); return tree; }
  return { render, reads, commands, opened, auth, async ready() { render(); for (let i = 0; i < 3; i++) { await flush(); render(); } return render(); } };
}
function nodes(tree) { if (!tree || typeof tree !== 'object') return []; if (Array.isArray(tree)) return tree.flatMap(nodes); return [tree, ...nodes(tree.props?.children), ...nodes(tree.props?.footer), ...nodes(tree.props?.header)]; }
const button = (h, title) => nodes(h.render()).find(n => n.props.title === title);
const scenarioButton = (h, name) => nodes(h.render()).find(n => n.props.accessibilityRole === 'radio' && JSON.stringify(n.props.children).includes(name));

test('noms de semaines : mois commun, changement de mois et d’année', () => {
  assert.equal(helpers.calendarProductsName(period), 'Épicerie 16-22 nov');
  assert.equal(helpers.calendarProductsName({ start_date: '2026-11-30', end_date: '2026-12-06' }), 'Épicerie 30 nov-6 déc');
  assert.equal(helpers.calendarProductsName({ start_date: '2026-12-28', end_date: '2027-01-03' }), 'Épicerie 28 déc 2026-3 janv 2027');
});
test('prix des lignes : rapprochement par ingrédient malgré les UUID temporaires différents', async () => {
  const h = harness(); await h.ready();
  const row = nodes(h.render()).find(n => typeof n.type === 'function' && n.props.article);
  assert.equal(row.props.article.id, 'calendar-rice'); assert.equal(row.props.besoin.item_ids[0], 'temporary-rice');
  assert.equal(row.props.besoin.amount, '3.00');
});
for (const [label, scenario] of [['Le moins cher', 'cheapest'], ['Maxi', 'maxi'], ['Metro', 'metro'], ['Super C', 'superc']]) {
  test(`création directe ${label} : période, nom, type et scénario puis ouverture de la ressource confirmée`, async () => {
    const h = harness(); await h.ready(); scenarioButton(h, label).props.onPress();
    button(h, 'Créer la liste').props.onPress(); await flush();
    assert.equal(h.commands.length, 1); const intent = h.commands[0];
    assert.equal(intent.path, '/api/v1/shopping-lists/from-calendar');
    assert.equal(intent.body.kind, 'products'); assert.equal(intent.body.name, 'Épicerie 16-22 nov');
    assert.equal(intent.body.pricing.scenario, scenario); assert.equal(intent.body.pricing.fingerprint, 'full-fingerprint');
    assert.equal(intent.body.preview_fingerprint, 'calendar-fingerprint'); assert.equal(intent.body.activate, true);
    assert.deepEqual(h.opened, ['created-list']);
  });
}
test('besoins sans prix : tous conservés dans le devis et la création sans exclusion', async () => {
  const h = harness({ partial: true }); await h.ready();
  button(h, 'Créer la liste').props.onPress(); await flush();
  assert.equal(h.commands.length, 1);
  assert.deepEqual(Array.from(h.commands[0].body.excluded_item_ids), []);
  assert.equal(h.commands[0].body.pricing.fingerprint, 'partial-fingerprint');
  assert.equal(h.commands[0].body.pricing.accept_partial, true);
  assert.equal(h.reads.filter(r => r[0] === 'prices').length, 1);
  const row = nodes(h.render()).find(n => typeof n.type === 'function' && n.props.article?.ingredient_id === 'milk');
  assert.match(JSON.stringify(row.type(row.props)), /- \$/);
  const counter = nodes(h.render()).find(n => typeof n.type === 'function' && n.props.label === 'Sans prix');
  assert.equal(counter.props.value, 1);
});
test('devis périmé refusé par le serveur : pas de navigation et actualisation proposée', async () => {
  const h = harness({ partial: true, send: async () => { throw new Error('Les prix ont changé. Actualise l’aperçu.'); } });
  await h.ready(); button(h, 'Créer la liste').props.onPress(); await flush();
  assert.equal(h.opened.length, 0); assert.match(JSON.stringify(h.render()), /ont changé/);
});
test('double appui et réponse serveur refusée : pas de doublon ni navigation', async () => {
  let finish; const h = harness({ send: () => new Promise(resolve => { finish = resolve; }) }); await h.ready();
  const press = button(h, 'Créer la liste').props.onPress; press(); press(); await flush(); assert.equal(h.commands.length, 1);
  finish(null); await flush(); assert.equal(h.opened.length, 0);
});
test('reprise incertaine : renvoie exactement la commande persistée même après changement de scénario', async () => {
  const pending = { key: 'same-key', path: '/api/v1/shopping-lists/from-calendar', body: { name: 'original' }, method: 'POST' };
  const h = harness({ pending }); await h.ready(); button(h, 'Reprendre la création').props.onPress(); await flush();
  assert.equal(h.commands[0], pending); assert.deepEqual(h.opened, ['created-list']);
});
test('changement de compte pendant la création : aucune navigation tardive', async () => {
  let finish;
  const h = harness({ partial: true, send: () => new Promise(resolve => { finish = resolve; }) });
  await h.ready(); button(h, 'Créer la liste').props.onPress(); await flush();
  h.auth.session = { user: { id: 'bob' } }; h.render(); finish({ id: 'alice-list' }); await flush();
  assert.equal(h.commands.length, 1); assert.equal(h.opened.length, 0);
});

test('scénario sans aucun produit chiffrable : création autorisée avec tous les besoins sans prix', async () => {
  const h = harness({ prices: async () => {
    const result = quote(); result.scenarios.forEach(s => { s.complete = false; s.needs[0].amount = null; s.needs[0].lines = []; }); return result;
  } }); await h.ready();
  assert.equal(button(h, 'Créer la liste').props.disabled, false);
  button(h, 'Créer la liste').props.onPress(); await flush();
  assert.equal(h.commands.length, 1); assert.equal(h.commands[0].body.pricing.accept_partial, true);
  assert.deepEqual(Array.from(h.commands[0].body.excluded_item_ids), []);
});

test('repas inaccessibles : aucune création sans confirmation et acceptation explicite envoyée', async () => {
  const h = harness({ excludedMeals: [{ meal_id: 'unavailable' }] }); await h.ready();
  button(h, 'Créer la liste').props.onPress(); assert.equal(h.commands.length, 0);
  button(h, 'Confirmer la création').props.onPress(); await flush();
  assert.equal(h.commands[0].body.accept_partial, true);
});

const visibleText = tree => {
  if (typeof tree === 'string' || typeof tree === 'number') return String(tree);
  if (!tree || typeof tree !== 'object') return '';
  return Array.isArray(tree) ? tree.map(visibleText).join(' ') : visibleText(tree.props?.children);
};
const radios = h => nodes(h.render()).filter(n => n.props.accessibilityRole === 'radio');

test('comparaison : quatre vrais montants visibles, sélection immédiate sans nouvelle requête', async () => {
  const data = quote();
  data.scenarios.forEach((s, i) => { s.known_amount = `${10 + i}.25`; s.store_count = i + 1; s.needs[0].amount = `${10 + i}.25`; });
  const h = harness({ prices: async () => data }); await h.ready();
  assert.equal(radios(h).length, 4);
  assert.deepEqual(radios(h).map(n => visibleText(n).trim()), ['Le moins cher 10,25 $', 'Maxi 11,25 $', 'Metro 12,25 $', 'Super C 13,25 $']);
  assert.equal(radios(h)[0].props.accessibilityState.selected, true);
  for (let i = 0; i < 4; i++) {
    radios(h)[i].props.onPress();
    assert.equal(radios(h).filter(n => n.props.accessibilityState.selected).length, 1);
    assert.equal(radios(h)[i].props.accessibilityState.selected, true);
    const tree = h.render();
    assert.match(visibleText(tree), new RegExp(`${10 + i},25`));
    const counters = nodes(tree).filter(n => typeof n.type === 'function' && n.props.label === 'Magasins');
    assert.equal(counters[0].props.value, i + 1);
    const row = nodes(tree).find(n => typeof n.type === 'function' && n.props.article);
    assert.equal(row.props.besoin.amount, `${10 + i}.25`);
    assert.equal(row.props.besoin.lines[0].sale.raw_source.retailer, i === 0 ? 'maxi' : data.scenarios[i].scenario);
  }
  assert.equal(h.reads.filter(r => r[0] === 'prices').length, 1);
});

test('montants incomplets ou inconnus : sous-total explicite, jamais de faux zéro', async () => {
  const data = quote(true);
  data.scenarios[1].needs.forEach(n => { n.amount = null; n.lines = []; });
  const h = harness({ partial: true, prices: async () => data }); await h.ready();
  assert.match(visibleText(h.render()), /Sous-total connu/);
  assert.ok(nodes(h.render()).some(n => n.type === 'Text' && n.props.children === '≈ 3,00 $'));
  assert.match(visibleText(radios(h)[0]), /≈ 3,00/);
  assert.doesNotMatch(visibleText(h.render()), /~/);
  assert.match(visibleText(radios(h)[1]), /- \$/);
  assert.doesNotMatch(visibleText(radios(h)[1]), /0,00/);
  radios(h)[1].props.onPress();
  assert.equal(nodes(h.render()).find(n => typeof n.type === 'function' && n.props.label === 'Sans prix').props.value, 2);
  assert.equal(button(h, 'Créer la liste').props.disabled, false);
});

for (const [width, fontScale, twoRows] of [[390, 1, false], [320, 1, true], [430, 2, true]]) {
  test(`comparaison adaptative : largeur ${width}, texte ×${fontScale}`, async () => {
    const h = harness({ width, fontScale }); await h.ready();
    for (const card of radios(h)) {
      assert.equal(card.props.style[1].flexBasis, twoRows ? '48%' : 0);
      assert.equal(nodes(card).filter(n => n.type === 'Text').some(n => n.props.numberOfLines), false);
    }
    assert.equal(radios(h).length, 4);
    assert.equal(nodes(h.render()).some(n => n.type === 'ScrollView'), false);
  });
}

test('barre fixe : création uniquement dans le footer, en dehors des ingrédients défilants', async () => {
  const h = harness(); await h.ready(); const tree = h.render();
  assert.equal(tree.type, 'Screen');
  assert.ok(nodes(tree.props.footer).some(n => n.props.title === 'Créer la liste'));
  assert.equal(nodes(tree.props.children).some(n => n.props.title === 'Créer la liste'), false);
  assert.equal(nodes(tree.props.footer).some(n => n.props.article), false);
  assert.ok(nodes(tree.props.children).some(n => n.props.article));
});

test('changement de semaine : recharger les besoins et devis, rétablir Le moins cher', async () => {
  const h = harness(); await h.ready(); scenarioButton(h, 'Metro').props.onPress();
  const next = { start_date: '2026-11-23', end_date: '2026-11-29' };
  h.render({ period: next }); await h.ready();
  assert.equal(radios(h)[0].props.accessibilityState.selected, true);
  assert.equal(h.reads.filter(r => r[0] === 'prices').length, 2);
  assert.equal(h.reads.filter(r => r[0] === 'calendar')[1][1].start_date, next.start_date);
  button(h, 'Créer la liste').props.onPress(); await flush();
  assert.equal(h.commands[0].body.start_date, next.start_date);
});

test('prix en erreur : conserver les ingrédients, quatre cartes indisponibles et reprise', async () => {
  const h = harness({ prices: async () => { throw new Error('Prix indisponibles'); } }); await h.ready();
  assert.equal(radios(h).length, 4);
  assert.ok(radios(h).every(n => n.props.disabled));
  assert.ok(nodes(h.render()).some(n => n.props.article));
  assert.equal(button(h, 'Créer la liste').props.disabled, true);
  button(h, 'Réessayer les prix').props.onPress(); await h.ready();
  assert.equal(h.reads.filter(r => r[0] === 'prices').length, 2);
});

test('chargement et erreur de besoins : action désactivée et possibilité de réessayer', async () => {
  const h = harness({ preview: async () => { throw new Error('Indisponible'); } });
  const tree = h.render();
  assert.ok(nodes(tree).some(n => n.type === 'Spinner'));
  assert.equal(nodes(tree.props.footer).find(n => n.props.title === 'Créer la liste').props.disabled, true);
  await h.ready(); assert.match(visibleText(h.render()), /Impossible de préparer/);
  assert.doesNotMatch(visibleText(h.render()), /Ton épicerie apparaîtra ici/);
  assert.ok(button(h, 'Actualiser l’aperçu'));
  assert.equal(button(h, 'Créer la liste').props.disabled, true);
});

test('actualiser après un devis périmé conserve le scénario choisi', async () => {
  const h = harness({ send: async () => { throw new Error('Devis périmé'); } }); await h.ready();
  scenarioButton(h, 'Metro').props.onPress(); button(h, 'Créer la liste').props.onPress(); await flush();
  button(h, 'Actualiser l’aperçu').props.onPress(); await h.ready();
  assert.equal(radios(h)[2].props.accessibilityState.selected, true);
  assert.equal(h.reads.filter(r => r[0] === 'prices').length, 2);
});

for (const [label, selectedScenario] of [['Le moins cher', 'cheapest'], ['Maxi', 'maxi'], ['Metro', 'metro'], ['Super C', 'superc']]) {
  test(`même semaine : créer une nouvelle copie ${label} après une copie Le moins cher`, async () => {
    const saved = [];
    const h = harness({
      lists: async () => ({ items: saved, total: saved.length }),
      send: async intent => {
        const list = { id: `saved-${saved.length + 1}`, source: 'calendar', kind: 'products', status: 'active', period,
          scenario: intent.body.pricing.scenario };
        saved.push(list); return list;
      },
    });
    await h.ready(); button(h, 'Créer la liste').props.onPress(); await flush();
    scenarioButton(h, label).props.onPress();
    button(h, 'Créer la liste').props.onPress(); await flush();
    assert.equal(h.commands.length, 2);
    assert.notEqual(h.commands[0].key, h.commands[1].key);
    assert.equal(h.commands[0].body.pricing.scenario, 'cheapest');
    assert.equal(h.commands[1].body.pricing.scenario, selectedScenario);
    assert.deepEqual(h.opened, ['saved-1', 'saved-2']);
    assert.equal(saved[0].scenario, 'cheapest');
    assert.equal(saved[1].scenario, selectedScenario);
    assert.equal(h.reads.filter(r => r[0] === 'lists').length, 0);
  });
}

for (const complete of [true, false]) {
  test(`résumé supérieur : libellé ${complete ? 'estimé' : 'connu'} et compteurs intégrés`, async () => {
    const h = harness({ partial: !complete }); await h.ready();
    const tree = h.render();
    const card = nodes(tree).find(n => n.type === 'View' && n.props.style?.paddingVertical === 16
      && nodes(n).some(child => child.props.style?.fontSize === 30));
    assert.ok(card);
    assert.match(visibleText(card), complete ? /Sous-total estimé/ : /Sous-total connu/);
    assert.doesNotMatch(visibleText(card), /~/);
    assert.deepEqual(nodes(card).filter(n => typeof n.type === 'function' && n.props.label).map(n => [n.props.label, n.props.value]),
      [['Magasins', 1], ['Sans prix', complete ? 0 : 1]]);
    const withoutCard = nodes(tree).filter(n => typeof n.type === 'function' && n.props.label);
    assert.equal(withoutCard.length, 2);
    assert.equal(radios(h).length, 4);
  });
}

test('calendrier : œufs et produits laitiers partagent un seul rayon sans perdre de besoin', async () => {
  const items = [ { ...article('eggs'), category: 'Œufs' }, { ...article('butter'), category: 'Produits laitiers' } ];
  const h = harness({ preview: () => ({ items, excluded_meals: [], preview_fingerprint: 'mixed-dairy' }) });
  await h.ready();
  const all = nodes(h.render());
  assert.equal(all.filter(n => n.type === 'Text' && n.props.children === 'PRODUITS LAITIERS ET ŒUFS').length, 1);
  assert.equal(all.filter(n => typeof n.type === 'function' && n.props.article).length, 2);
  assert.equal(all.some(n => n.type === 'Text' && ['Œufs', 'Produits laitiers'].includes(n.props.children)), false);
});

test('produits du calendrier : photos du scénario choisi, panier de remplacement et plats au toucher uniquement', async () => {
  const data = quote();
  data.scenarios.forEach(s => { s.needs[0].lines[0].sale.raw_source.image_url = `https://images.example/${s.scenario}.jpg`; });
  const ingredient = { ...article(), name: 'Riz', contributions: [{ recipe_name: 'Poulet et riz' }, { recipe_name: 'Poulet et riz' }, { recipe_name: null }, { recipe_name: 'Riz aux légumes' }] };
  const h = harness({ prices: async () => data, preview: () => ({ items: [ingredient], excluded_meals: [], preview_fingerprint: 'recipes' }) });
  await h.ready();
  const row = () => nodes(h.render()).find(n => typeof n.type === 'function' && n.props.article);
  const renderRow = () => { const n = row(); return n.type(n.props); };
  assert.doesNotMatch(visibleText(renderRow()), /Poulet et riz|Riz aux légumes/);
  assert.equal(nodes(renderRow()).find(n => n.type === 'ProductImage').props.uri, 'https://images.example/cheapest.jpg');
  scenarioButton(h, 'Maxi').props.onPress();
  assert.equal(nodes(renderRow()).find(n => n.type === 'ProductImage').props.uri, 'https://images.example/maxi.jpg');
  renderRow().props.onPress();
  let modal = nodes(h.render()).find(n => n.type === 'Modal');
  assert.ok(modal); assert.match(visibleText(modal), /Plats concernés/);
  assert.equal(nodes(modal).filter(n => n.props.children === 'Poulet et riz').length, 1);
  assert.match(visibleText(modal), /Riz aux légumes/);
  button(h, 'Fermer').props.onPress(); assert.equal(nodes(h.render()).some(n => n.type === 'Modal'), false);
  const n = row();
  const withoutPrice = n.type({ ...n.props, besoin: undefined });
  assert.equal(withoutPrice.props.accessibilityRole, 'button');
  assert.equal(nodes(withoutPrice).find(n => n.type === 'ProductImage').props.uri, null);
  assert.match(visibleText(withoutPrice), /- \$/);
  renderRow().props.onPress(); h.render({ period: { start_date: '2026-11-23', end_date: '2026-11-29' } });
  assert.equal(nodes(h.render()).some(n => n.type === 'Modal'), false);
});

test('sans prix : compteur brun sur fond blanc sans explication, total des articles réservé au bas', async () => {
  const h = harness({ partial: true }); await h.ready();
  const counters = nodes(h.render()).filter(n => typeof n.type === 'function' && n.props.label);
  assert.equal(counters.some(n => n.props.label === 'Articles'), false);
  const counter = counters.find(n => n.props.label === 'Sans prix');
  const tree = counter.type(counter.props);
  assert.equal(tree.props.accessibilityLabel, '1 article sans prix');
  assert.match(visibleText(tree), /article sans prix/); assert.doesNotMatch(visibleText(tree), /Non inclus dans le sous-total/);
  assert.equal(Object.assign({}, ...tree.props.style.filter(Boolean)).backgroundColor, 'white');
  assert.equal(nodes(tree).find(n => n.type === 'Icon').props.color, '#655020');
  assert.ok(nodes(h.render().props.footer).some(n => n.props.accessibilityLabel === '2 articles'));
});

test('aperçu d’une période libre : bornes exactes entre mois et prix du jour conservés à la création', async () => {
  const period = { start_date: '2026-12-28', end_date: '2027-01-14' };
  const h = harness(); h.render({ period }); await h.ready();
  const read = h.reads.find(r => r[0] === 'calendar')[1];
  assert.equal(read.start_date, period.start_date); assert.equal(read.end_date, period.end_date);
  assert.equal(read.purchase_date, '2026-11-19');
  button(h, 'Créer la liste').props.onPress(); await flush();
  assert.equal(h.commands[0].body.start_date, period.start_date); assert.equal(h.commands[0].body.end_date, period.end_date);
  assert.equal(h.commands[0].body.purchase_date, '2026-11-19');
});
