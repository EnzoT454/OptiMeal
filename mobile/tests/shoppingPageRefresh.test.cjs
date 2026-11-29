const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const flush = () => new Promise(setImmediate);

function pageHarness() {
  let cursor = 0, refreshKey;
  const hooks = [], effects = [], requests = [], exports = {};
  const auth = { session: { user: { id: 'alice' } } };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../components/lists/useShoppingPage.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, { exports, Error, require(name) {
    if (name === 'react') return {
      useRef(value) { const i = cursor++; return hooks[i] ??= { current: value }; },
      useState(initial) { const i = cursor++; hooks[i] ??= { value: initial }; return [hooks[i].value, value => { hooks[i].value = typeof value === 'function' ? value(hooks[i].value) : value; }]; },
      useCallback(fn, deps) { const i = cursor++; if (!hooks[i] || deps.some((v, n) => v !== hooks[i].deps[n])) hooks[i] = { fn, deps }; return hooks[i].fn; },
    };
    if (name.endsWith('AuthContext')) return { useAuth: () => auth };
    if (name === '@react-navigation/native') return { useFocusEffect(fn) {
      const i = cursor++;
      if (hooks[i]?.fn !== fn) effects.push(() => { hooks[i]?.cleanup?.(); hooks[i] = { fn, cleanup: fn() }; });
    } };
    throw new Error(name);
  } });
  function render() {
    cursor = 0;
    const page = exports.useShoppingPage('lists:current', offset => new Promise((resolve, reject) => requests.push({ offset, resolve, reject })), item => item.id, refreshKey);
    effects.splice(0).forEach(fn => fn());
    return page;
  }
  return { render, requests, auth, refresh(id) { refreshKey = id; return render(); } };
}

test('récentes déjà montées : une création confirmée recharge la première page et reste présente après un nouveau rendu', async () => {
  const h = pageHarness(); h.render();
  h.requests[0].resolve({ items: [{ id: 'old' }], total: 1 }); await flush();
  assert.equal(h.render().items[0].id, 'old');
  h.refresh('created-from-calendar');
  assert.equal(h.requests.length, 2); assert.equal(h.requests[1].offset, 0);
  h.requests[1].resolve({ items: [{ id: 'created-from-calendar', source: 'calendar', status: 'active' }, { id: 'old' }], total: 2 }); await flush();
  assert.equal(h.render().items[0].id, 'created-from-calendar');
  assert.equal(h.render().total, 2);
  assert.equal(h.requests.length, 2);
});

test('une lecture commencée avant la création ne peut pas retirer la nouvelle liste des récentes', async () => {
  const h = pageHarness(); h.render(); h.refresh('created-from-calendar');
  assert.equal(h.requests.length, 2);
  h.requests[1].resolve({ items: [{ id: 'created-from-calendar' }], total: 1 }); await flush();
  h.requests[0].resolve({ items: [], total: 0 }); await flush();
  assert.equal(h.render().items[0].id, 'created-from-calendar');
  assert.equal(h.render().total, 1);
});

test('échec du rechargement : signaler l’erreur sans inventer une liste locale', async () => {
  const h = pageHarness(); h.render();
  h.requests[0].resolve({ items: [], total: 0 }); await flush();
  h.refresh('created-from-calendar'); h.requests[1].reject(new Error('Serveur indisponible')); await flush();
  assert.equal(h.render().items.length, 0);
  assert.equal(h.render().error, 'Serveur indisponible');
});
