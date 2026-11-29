const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, requireMock) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, { exports, require: requireMock, URLSearchParams, Date });
  return exports;
}
const resource = id => ({ id, status: 'active', source: 'calendar', kind: 'products', name: `Épicerie ${id}` });
function client(items) {
  const calls = [], page = { items, total: items.length, limit: 5, offset: 0, meta: {} };
  const services = load('services/shoppingLists.ts', name => {
    if (name === 'expo-crypto') return { randomUUID: () => 'unused' };
    if (name === './api') return { api: async (url, options, retry, timeout, user) => {
      calls.push({ url, user }); return page;
    } };
    throw new Error(name);
  });
  return { services, page, calls };
}

test('retour du calendrier : recharger les récentes en conservant l’ordre du serveur', async () => {
  const navigation = load('services/shoppingNavigation.ts', () => { throw new Error('Unexpected import'); });
  const stack = navigation.shoppingListDestination('calendar-created').state;
  const { StackRouter, StackActions } = await import('@react-navigation/routers');
  const router = StackRouter({});
  const options = { routeNames: ['Lists', 'ShoppingDetail'], routeParamList: {}, routeGetIdList: {} };
  const hydrated = router.getRehydratedState({ ...stack, stale: true }, options);
  const afterBack = router.getStateForAction(hydrated, StackActions.pop(1), options);
  assert.equal(afterBack.index, 0);
  assert.equal(afterBack.routes[0].params.refreshListId, 'calendar-created');
  const c = client([resource('calendar-created'), resource('older')]);
  assert.equal(await c.services.fetchLists(0, 'current', undefined, 'alice', 5), c.page);
  assert.equal(c.page.items[0].id, 'calendar-created');
  assert.deepEqual(c.calls, [{ url: '/api/v1/shopping-lists?limit=5&offset=0&collection=current', user: 'alice' }]);
});

test('une liste ancienne simplement ouverte ne remplace pas une liste plus récemment modifiée', async () => {
  const c = client([resource('modified-now'), resource('created-before'), resource('opened-only')]);
  const result = await c.services.fetchLists(0, 'current', undefined, 'alice', 5);
  assert.deepEqual(Array.from(result.items, x => x.id), ['modified-now', 'created-before', 'opened-only']);
  assert.equal(c.calls.length, 1);
});
