const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function screen(file, { states = {}, reply = { item: { entries: [] } }, period = null } = {}) {
  let cursor = 0;
  const effects = [], calls = [], timers = [], navigations = [];
  const shopping = { ready: true, period, error: '', async select(next) { shopping.period = next; return true; } };
  const jsx = (type, props) => ({ type, props: props ?? {} });
  const native = new Proxy({ StyleSheet: { create: x => x, absoluteFill: {}, hairlineWidth: 1 }, Platform: { OS: 'ios' } },
    { get: (object, name) => object[name] ?? String(name) });
  const api = async (...args) => { calls.push(args); return reply; };
  const react = { useCallback: fn => fn, useEffect: fn => effects.push(fn), useState(initial) {
    const index = cursor++;
    if (!Object.hasOwn(states, index)) states[index] = typeof initial === 'function' ? initial() : initial;
    return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
  } };
  function load(relative) {
    const exports = {};
    const source = fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');
    vm.runInNewContext(ts.transpileModule(source, { compilerOptions: {
      module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
    } }).outputText, { exports, URLSearchParams,
      setTimeout: callback => { timers.push(callback); return timers.length; }, clearTimeout() {},
      require: name => {
        if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'Fragment' };
        if (name === 'react') return react;
        if (name === 'react-native') return native;
        if (name.endsWith('services/api')) return { api };
        if (name.endsWith('AuthContext')) return { useAuth: () => ({ session: { user: { id: 'alice' } } }) };
        if (name.endsWith('useShoppingPeriod')) return { useShoppingPeriod: () => shopping };
        if (name.endsWith('shoppingPeriod')) return load('services/shoppingPeriod.ts');
        if (name.endsWith('shoppingNavigation')) return load('services/shoppingNavigation.ts');
        if (name.endsWith('/planning')) return load('components/planning.ts');
        if (name.endsWith('/MonthGrid')) return load('components/MonthGrid.tsx');
        if (name === '@react-navigation/native') return { useNavigation: () => ({ navigate: (...args) => navigations.push(args) }), useFocusEffect: fn => effects.push(fn) };
        if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
        if (name.endsWith('/recipes')) return new Proxy({ recipeColors: new Proxy({}, { get: (_, color) => '#' + String(color) }), recipeStyles: new Proxy({}, { get: () => ({}) }) }, { get: (object, key) => object[key] ?? String(key) });
        return { __esModule: true, default: name };
      } });
    return exports;
  }
  const module = load(file);
  return { render: props => { cursor = 0; return module.default(props); }, effects, calls, timers, states, navigations, shopping };
}
function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  const children = typeof tree.type === 'function' ? tree.type(tree.props) : tree.props?.children;
  return [tree, ...nodes(children), ...nodes(tree.props?.header)];
}
const content = tree => nodes(tree).flatMap(n => Array.isArray(n.props?.children) ? n.props.children : [n.props?.children]).filter(v => typeof v === 'string').join(' ');
const meal = { id: 'meal_a', date: '2026-11-02', meal: 'souper', servings: 2, recipe_id: 'recipe_a', recipe_name: 'Soupe maison', recipe_image_url: null, free_text: null, is_leftover: false };

for (const fields of [{ recipe_name: null }, { recipe_name: null, recipe_id: null, is_leftover: true }]) {
  test(`recette indisponible (id=${fields.recipe_id === null ? 'supprimée' : 'privée'}) : libellé et actions adaptées`, () => {
    const s = screen('components/MealActionsSheet.tsx');
    const tree = s.render({ repas: { ...meal, ...fields } });
    const labels = nodes(tree).map(n => n.props?.texte).filter(Boolean);
    assert.match(content(tree), /Recette indisponible/);
    assert.equal(labels.includes('Voir la recette'), false);
    assert.equal(labels.includes('Prévoir les restes'), false);
    assert.equal(labels.includes('Dupliquer'), false);
    assert.ok(labels.includes('Déplacer'));
    assert.ok(labels.includes('Retirer du calendrier'));
    assert.ok(nodes(tree).find(n => n.props?.accessibilityLabel === 'Une portion de plus'));
  });
}

test('recette accessible : conserver ouverture, duplication et restes ; notes toujours duplicables', () => {
  for (const entry of [meal, { ...meal, recipe_id: null, recipe_name: null, free_text: 'Resto' }]) {
    const s = screen('components/MealActionsSheet.tsx');
    const tree = s.render({ repas: entry });
    const labels = nodes(tree).map(n => n.props?.texte).filter(Boolean);
    assert.ok(labels.includes('Dupliquer'));
    assert.equal(labels.includes('Voir la recette'), entry.recipe_id !== null);
    assert.equal(labels.includes('Prévoir les restes'), entry.recipe_id !== null);
    assert.doesNotMatch(content(tree), /Recette indisponible/);
  }
});

test('carte calendrier et retour au focus : recharger et remplacer un ancien nom par Recette indisponible', async () => {
    const s = screen('app/CalendarScreen.tsx', { states: { 0: new Date(2026, 10, 2), 1: new Date(2026, 10, 2), 2: false, 3: [meal], 4: false },
  reply: { item: { entries: [{ ...meal, recipe_name: null, recipe_id: null }] } } });
  assert.match(content(s.render()), /Soupe maison/);
  s.effects[0]();
  await new Promise(setImmediate);
  const tree = s.render();
  assert.match(content(tree), /Recette indisponible/);
  assert.doesNotMatch(content(tree), /Soupe maison/);
  assert.ok(s.calls.some(call => call[0] === '/api/v1/plans?week=2026-11-02'));
  assert.equal(s.states[7], null);
});

// ---- « Ajouter au souper » (AddMealSheet) ----
// Ordre des états : 0 moment, 1 mode, 2 note, 3 recherche, 4 recettes, 5 chargement, 6 erreur recettes, 7 portions, 8 erreur, 9 en cours, 10 ajoutés
const soupe = { id: 'recipe_a', name: 'Soupe', total_time_minutes: 20, servings: 2 };
const sheetProps = (extra = {}) => {
  const added = [], removed = [];
  return { added, removed, props: { jour: new Date(2026, 10, 2), repasDuJour: [], onClose() {},
    onAdd: async (...args) => { added.push(args); return { ...meal, id: 'new' }; },
    onRemove: async id => { removed.push(id); return true; }, ...extra } };
};

for (const mode of ['recette', 'favoris']) {
  test(`sélecteur ${mode} : demander uniquement les recettes accessibles et vider la liste précédente`, async () => {
    const s = screen('components/AddMealSheet.tsx', { states: { 1: mode, 4: [soupe] }, reply: { items: [] } });
    s.render(sheetProps().props);
    s.effects[1]();
    assert.equal(s.states[4].length, 0);
    assert.equal(s.states[5], true);                                   // chargement en cours
    s.timers[0]();
    await new Promise(setImmediate);
    const query = new URLSearchParams(s.calls[0][0].split('?')[1]);
    assert.equal(query.get('scope'), mode === 'favoris' ? 'favorites' : 'accessible');
    assert.equal(s.states[4].length, 0);
  });
}

test('ajouter un repas : le titre dit où on ajoute et chaque moment montre son nombre de plats', () => {
  const s = screen('components/AddMealSheet.tsx', { states: { 0: 'souper', 4: [soupe], 5: false } });
  const { props } = sheetProps({ repasDuJour: [meal, { ...meal, id: 'meal_b', recipe_id: 'recipe_b' }] });
  const text = content(s.render(props));
  assert.match(text, /Ajouter\s+au souper/);
  const souper = nodes(s.render(props)).find(n => n.props?.accessibilityLabel === 'Souper, 2 plats');
  assert.ok(souper);
  assert.equal(nodes(s.render(props)).some(n => n.props?.accessibilityLabel === 'Dîner'), true);
});

test('ajouter un repas : le moment proposé est le premier qui manque ce jour-là', () => {
  const s = screen('components/AddMealSheet.tsx');
  s.render(sheetProps({ repasDuJour: [meal] }).props);                // un souper est déjà prévu
  s.effects[0]();
  assert.equal(s.states[0], 'diner');
});

test('ajouter un repas : + ajoute tout de suite au moment choisi, la fenêtre reste ouverte', async () => {
  const s = screen('components/AddMealSheet.tsx', { states: { 0: 'souper', 4: [soupe], 5: false } });
  const h = sheetProps();
  nodes(s.render(h.props)).find(n => n.props?.accessibilityLabel === 'Ajouter Soupe au souper').props.onPress();
  await new Promise(setImmediate);
  assert.equal(h.added.length, 1);
  assert.deepEqual([h.added[0][0], h.added[0][1].id, h.added[0][2], h.added[0][3]], ['souper', 'recipe_a', '', 2]);
  assert.equal(s.states[10], 1);                                       // « 1 plat ajouté »
  assert.match(content(s.render(h.props)), /1 plat ajouté/);
  assert.ok(nodes(s.render(h.props)).find(n => n.props?.title === 'Terminé'));
});

test('ajouter un repas : ✓ retire le plat de ce moment', async () => {
  const s = screen('components/AddMealSheet.tsx', { states: { 0: 'souper', 4: [soupe], 5: false } });
  const h = sheetProps({ repasDuJour: [{ ...meal, recipe_id: 'recipe_a' }] });
  nodes(s.render(h.props)).find(n => n.props?.accessibilityLabel === 'Retirer Soupe au souper').props.onPress();
  await new Promise(setImmediate);
  assert.deepEqual(h.removed, ['meal_a']);
  assert.equal(h.added.length, 0);
});

test('calendrier : ouvrir la fiche et ses évaluations ferme le menu sans créer de vote', () => {
  const s = screen('app/CalendarScreen.tsx', { states: { 0: new Date(2026, 10, 2), 1: new Date(2026, 10, 2), 2: false, 3: [meal], 4: false, 7: meal } });
  const tree = s.render();
  const menu = nodes(tree).find(node => node.props?.onVoirRecette);
  menu.props.onVoirRecette(meal.recipe_id);
  assert.equal(s.navigations.length, 1);
  assert.equal(s.navigations[0][0], 'Recettes');
  assert.equal(s.navigations[0][1].screen, 'Detail');
  assert.equal(s.navigations[0][1].params.id, meal.recipe_id);
  assert.equal(s.states[7], null);
  assert.equal(s.calls.length, 0);
});

for (const entry of [{ ...meal, recipe_name: null }, { ...meal, recipe_id: null, recipe_name: null, free_text: 'Resto' }]) {
  test(`calendrier : aucune ouverture ni notation pour ${entry.free_text ?? 'recette inaccessible'}`, () => {
    const s = screen('app/CalendarScreen.tsx', { states: { 0: new Date(2026, 10, 2), 1: new Date(2026, 10, 2), 2: false, 3: [entry], 4: false, 7: entry } });
    const menu = nodes(s.render()).find(node => node.props?.onVoirRecette);
    menu.props.onVoirRecette(meal.recipe_id);
    assert.equal(s.navigations.length, 0);
    assert.equal(s.calls.length, 0);
  });
}

test('calendrier : Épicerie conserve sa période indépendante de la semaine et ouvre la liste par identifiant', () => {
  const s = screen('app/CalendarScreen.tsx', { states: { 0: new Date(2027, 0, 4), 1: new Date(2027, 0, 4), 2: false, 3: [], 4: false, 8: 'epicerie' }, period: { start_date: '2027-01-05', end_date: '2027-01-15' } });
  let tree = s.render();
  const lists = nodes(tree).find(n => n.props?.period && n.props?.onOpen);
  assert.equal(lists.props.period.start_date, '2027-01-05'); assert.equal(lists.props.period.end_date, '2027-01-15');
  assert.equal(lists.props.onCreate, undefined);
  lists.props.onOpen('same-list');
  assert.equal(s.navigations[0][0], 'Liste');
  const destination = s.navigations[0][1].state;
  assert.equal(destination.routes[0].name, 'Lists');
  assert.equal(destination.routes[1].params.id, 'same-list');
  assert.equal(nodes(tree).some(n => n.props?.accessibilityLabel === 'Semaine suivante'), false);
  const edit = nodes(tree).find(n => n.props?.accessibilityLabel === 'Modifier la période');
  assert.equal(edit.props.accessibilityRole, 'button');
  assert.ok(edit.props.style({ pressed: false }).minWidth >= 48);
  assert.equal(nodes(tree).some(n => n.props?.title === 'Changer la période'), false);
  edit.props.onPress();
  tree = s.render();
  assert.equal(nodes(tree).find(n => n.props?.initial && n.props?.onConfirm).props.initial.start_date, '2027-01-05');
  assert.equal(s.calls.length, 0);
});
test('calendrier : premier aperçu vide, bouton fixe, annulation sans calcul puis période validée', async () => {
  const s = screen('app/CalendarScreen.tsx');
  let tree = s.render();
  const footerButton = nodes(tree.props.footer).find(n => n.props?.title === 'Aperçu liste d’épicerie');
  assert.ok(footerButton); assert.equal(nodes(tree.props.children).some(n => n.props?.title === 'Aperçu liste d’épicerie'), false);
  nodes(tree).find(n => n.props?.accessibilityRole === 'tab' && content(n) === 'Épicerie').props.onPress();
  tree = s.render();
  assert.equal(nodes(tree).some(n => n.props?.period && n.props?.onOpen), false);
  assert.match(content(tree), /Ajoute des plats dans le calendrier/);
  nodes(tree.props.footer).find(n => n.props?.title === 'Aperçu liste d’épicerie').props.onPress();
  let picker = nodes(s.render()).find(n => n.props?.initial && n.props?.onConfirm);
  picker.props.onClose(); assert.equal(nodes(s.render()).some(n => n.props?.initial), false);
  assert.equal(s.shopping.period, null);
  nodes(s.render()).find(n => n.props?.title === 'Choisir une période').props.onPress();
  picker = nodes(s.render()).find(n => n.props?.initial && n.props?.onConfirm);
  await picker.props.onConfirm({ start_date: '2026-12-04', end_date: '2026-12-16' });
  const preview = nodes(s.render()).find(n => n.props?.period && n.props?.onOpen);
  assert.equal(preview.props.period.end_date, '2026-12-16'); assert.equal(s.calls.length, 0);
});
