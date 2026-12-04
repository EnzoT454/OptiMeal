const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const tick = () => new Promise(setImmediate);
const json = value => JSON.parse(JSON.stringify(value));
const initial = { start_date: '2026-11-30', end_date: '2026-12-06' };

function harness(file, options = {}) {
  const slots = [], effects = [], reads = [], writes = [], plans = [], confirmed = [];
  let cursor = 0, argument = options.user ?? 'alice', closed = 0;
  const jsx = (type, props) => ({ type, props: props ?? {} });
  const cache = new Map();
  function load(relative) {
    if (cache.has(relative)) return cache.get(relative);
    const exports = {}; cache.set(relative, exports);
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', relative), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    }).outputText, { exports, require(name) {
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
      if (name === 'react') return {
        useState(initial) { const i = cursor++; slots[i] ??= { value: typeof initial === 'function' ? initial() : initial }; return [slots[i].value, value => { slots[i].value = typeof value === 'function' ? value(slots[i].value) : value; }]; },
        useRef(current) { const i = cursor++; return slots[i] ??= { current }; },
        useEffect(fn, deps) { const i = cursor++; if (!slots[i] || deps.some((value, n) => value !== slots[i].deps[n])) {
          const old = slots[i]; slots[i] = { deps }; effects.push(() => { old?.cleanup?.(); slots[i].cleanup = fn(); });
        } },
      };
      if (name === 'react-native') return { ActivityIndicator: 'Spinner', Modal: 'Modal', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View', StyleSheet: { create: x => x } };
      if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
      if (name.includes('@expo/vector-icons')) return { __esModule: true, default: 'Icon' };
      if (name.endsWith('/recipes')) return { RecipeButton: 'Button', recipeColors: { green: '#216b48', light: '#edf5ec' }, recipeStyles: {} };
      if (name.endsWith('/shoppingPeriod')) return load('services/shoppingPeriod.ts');
      if (name.endsWith('/accountStorage')) return {
        readAccountJSON: async (user, key) => { reads.push({ user, key }); return options.read ? options.read(user) : options.stored ?? null; },
        writeAccountJSON: async (user, key, value) => { writes.push({ user, key, value }); if (options.write) await options.write(user, value); },
      };
      if (name.endsWith('/MonthGrid')) return load('components/MonthGrid.tsx');
      if (name.endsWith('/planning')) return { ...load('components/planning.ts'), getPlan: async week => { plans.push(week); return options.plan ? options.plan(week) : { entries: [{ date: '2026-12-04', meal: 'souper' }, { date: '2026-12-04', meal: 'dejeuner' }] }; } };
      if (name.endsWith('/api')) return { api() {} };
      throw new Error(name);
    } });
    return exports;
  }
  const module = load(file);
  const props = { initial, error: '', onClose: () => { closed++; }, onConfirm: async value => { confirmed.push(value); return true; } };
  function render(next = argument) {
    argument = next; cursor = 0;
    const result = module.default ? module.default(props) : module.useShoppingPeriod ? module.useShoppingPeriod(argument) : module;
    while (effects.length) effects.shift()();
    return result;
  }
  return { module, reads, writes, plans, confirmed, props, render, get closed() { return closed; }, async ready(user) { render(user); await tick(); return render(); } };
}
function nodes(tree) { if (!tree || typeof tree !== 'object') return []; return Array.isArray(tree) ? tree.flatMap(nodes) : [tree, ...nodes(tree.props?.children)]; }
const button = (h, title) => nodes(h.render()).find(n => n.props.title === title);
const grid = h => nodes(h.render()).find(n => typeof n.type === 'function' && n.props.selection);

test('périodes : dates réelles, ordre, journée unique et changement d’année', () => {
  const { isShoppingPeriod: valid, shoppingPeriodLabel: label } = harness('services/shoppingPeriod.ts').module;
  for (const value of [null, {}, { start_date: '2026-02-30', end_date: '2026-03-04' }, { start_date: '2026-12-06', end_date: '2026-12-04' }]) assert.equal(valid(value), false);
  assert.equal(valid(initial), true); assert.equal(valid({ start_date: '2026-12-04', end_date: '2026-12-04' }), true);
  assert.match(label({ start_date: '2026-12-28', end_date: '2027-01-14' }), /2026.*2027/);
});

test('première ouverture vide, période conservée par compte et restaurée au remontage', async () => {
  const h = harness('components/lists/useShoppingPeriod.ts');
  assert.equal(h.render().ready, false);
  assert.equal((await h.ready()).period, null);
  assert.equal(await h.render().select(initial), true);
  assert.deepEqual(json(h.render().period), initial); assert.equal(h.writes[0].user, 'alice');
  h.render('bob'); assert.equal(h.render().period, null);
  await tick(); assert.equal(h.render().period, null);
  const restored = harness('components/lists/useShoppingPeriod.ts', { stored: initial });
  assert.deepEqual(json((await restored.ready()).period), initial);
});

test('échec de sauvegarde : garder la période confirmée et proposer une reprise', async () => {
  const h = harness('components/lists/useShoppingPeriod.ts', { stored: initial, write: () => { throw new Error('storage'); } });
  await h.ready(); assert.equal(await h.render().select({ start_date: '2026-12-04', end_date: '2026-12-10' }), false);
  assert.deepEqual(json(h.render().period), initial); assert.match(h.render().error, /Réessaie/);
});

test('lecture et sauvegarde tardives du compte précédent ignorées', async () => {
  let readAlice, writeBob;
  const h = harness('components/lists/useShoppingPeriod.ts', {
    read: user => user === 'alice' ? new Promise(resolve => { readAlice = resolve; }) : null,
    write: () => new Promise(resolve => { writeBob = resolve; }),
  });
  h.render('alice'); await tick(); h.render('bob'); await tick();
  readAlice(initial); await tick(); assert.equal(h.render().period, null);
  const saved = h.render().select(initial); await tick();
  h.render('carol'); await tick(); writeBob(); assert.equal(await saved, false);
  assert.equal(h.render().period, null);
});

test('sélection : mêmes points colorés, une journée, bornes inversées et navigation entre mois', async () => {
  const h = harness('components/ShoppingPeriodSheet.tsx'); await h.ready();
  let g = grid(h);
  assert.deepEqual(Array.from(g.props.points['2026-12-04']).sort(), ['dejeuner', 'souper']);
  const renderedGrid = g.type(g.props);
  const day = nodes(renderedGrid).find(n => n.props.accessibilityLabel?.startsWith('Choisir le 4 décembre 2026'));
  assert.ok(day); assert.match(day.props.accessibilityLabel, /Déjeuner.*Souper/);
  assert.equal(nodes(day).filter(n => n.type === 'View' && n.props.style?.some?.(s => s?.backgroundColor === '#22A05A')).length, 1);
  g.props.onJour(new Date(2026, 11, 4)); grid(h).props.onJour(new Date(2026, 11, 4));
  await button(h, 'Voir l’aperçu').props.onPress(); await tick();
  assert.deepEqual(json(h.confirmed[0]), { start_date: '2026-12-04', end_date: '2026-12-04' });
  g = grid(h); g.props.onJour(new Date(2026, 11, 20)); assert.equal(button(h, 'Voir l’aperçu').props.disabled, true);
  grid(h).props.onJour(new Date(2026, 11, 10));
  assert.deepEqual(json(grid(h).props.selection), { start_date: '2026-12-10', end_date: '2026-12-20' });
  grid(h).props.onMois(2); h.render(); await tick();
  assert.ok(h.plans.some(week => week.startsWith('2027-01')));
  nodes(h.render()).find(n => n.props.accessibilityLabel === 'Choisir la date de fin').props.onPress();
  grid(h).props.onJour(new Date(2027, 0, 14));
  assert.equal(grid(h).props.selection.end_date, '2027-01-14');
  button(h, 'Annuler').props.onPress(); assert.equal(h.closed, 1); assert.equal(h.confirmed.length, 1);
});

test('points du calendrier : ignorer une ancienne réponse et permettre de réessayer après erreur', async () => {
  const pending = [];
  const h = harness('components/ShoppingPeriodSheet.tsx', { plan: week => new Promise(resolve => { pending.push({ week, resolve }); }) });
  h.render(); const oldMonth = pending.splice(0);
  grid(h).props.onMois(1); h.render(); const newMonth = pending.splice(0);
  oldMonth.forEach(p => p.resolve({ entries: [{ date: '2026-11-04', meal: 'dejeuner' }] }));
  await tick(); assert.equal(grid(h).props.points['2026-11-04'], undefined);
  newMonth.forEach(p => p.resolve({ entries: [{ date: '2026-12-04', meal: 'souper' }] }));
  await tick(); assert.deepEqual(Array.from(grid(h).props.points['2026-12-04']), ['souper']);
  const fail = harness('components/ShoppingPeriodSheet.tsx', { plan: () => { throw new Error('network'); } });
  await fail.ready(); assert.ok(button(fail, 'Réessayer les repas')); assert.equal(fail.confirmed.length, 0);
});
