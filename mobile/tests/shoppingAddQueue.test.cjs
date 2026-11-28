const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const flush = () => new Promise(setImmediate);
const clone = value => JSON.parse(JSON.stringify(value));
class ApiError extends Error { constructor(status) { super(`Erreur ${status}`); this.status = status; } }
function setup({ send, stored = [], write } = {}) {
  const exports = {}; let key = 0, resource = { id: 'list', revision: 2, items: [] }, state, storage = clone(stored);
  const calls = [], accepted = [];
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname, '../services/shoppingAddQueue.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, Error, Promise, JSON, require: name => name.endsWith('/api') ? { ApiError } : {
    listCommand: (path, body, method) => ({ key: `fresh-${++key}`, path, body, method }),
  } });
  const queue = new exports.ShoppingAddQueue({ current: () => resource, read: async () => storage,
    write: async entries => { if (write) await write(entries); storage = clone(entries); },
    send: async intent => { calls.push(clone(intent)); return send ? send(intent, calls.length) : { ...resource, revision: resource.revision + 1 }; },
    refresh: async () => resource,
    accept: value => { resource = value; accepted.push(value); }, changed: value => { state = value; },
  });
  return { queue, calls, accepted, state: () => state, storage: () => storage, setResource: value => { resource = value; } };
}
const intent = (name, key = name) => ({ key, method: 'POST', path: '/api/v1/shopping-lists/list/items', body: { expected_revision: 2, name, ingredient_id: null, merge: 'separate' } });

test('la saisie suivante est acceptée pendant l’envoi ; les révisions suivent les réponses serveur', async () => {
  let finish;
  const h = setup({ send: (command, n) => n === 1 ? new Promise(resolve => { finish = resolve; }) : { id: 'list', revision: 4, items: [] } });
  await h.queue.load();
  assert.equal(await h.queue.enqueue(intent('Pain')), true); await flush();
  assert.equal(await h.queue.enqueue(intent('Lait')), true);
  assert.equal(h.calls.length, 1); assert.equal(h.storage().length, 2);
  finish({ id: 'list', revision: 3, items: [] }); await flush(); await flush();
  assert.equal(h.calls.length, 2); assert.equal(h.calls[1].body.expected_revision, 3);
  assert.equal(h.state().entries.length, 0); assert.equal(h.storage().length, 0);
});

test('réponse perdue : les ajouts suivants attendent et la reprise garde clé et corps exacts', async () => {
  const h = setup({ send: (command, n) => { if (n === 1) throw new Error('Réseau'); return { id: 'list', revision: n + 2, items: [] }; } });
  await h.queue.load();
  await h.queue.enqueue(intent('Pain')); await flush();
  assert.equal(h.state().paused, true); assert.equal(h.storage().length, 1);
  assert.equal(await h.queue.enqueue(intent('Lait')), false);
  h.setResource({ id: 'list', revision: 3, items: [] });
  await h.queue.resume();
  assert.deepEqual(h.calls[0], h.calls[1]); assert.equal(h.storage().length, 0);
});

test('réouverture : aucune reprise automatique et commande déjà envoyée inchangée', async () => {
  const pending = { intent: intent('Pain'), prepared: true };
  const h = setup({ stored: [pending] }); await h.queue.load();
  assert.equal(h.calls.length, 0); assert.equal(h.state().paused, true);
  h.setResource({ id: 'list', revision: 9, items: [] });
  await h.queue.resume(); assert.deepEqual(h.calls[0], pending.intent);
});

test('conflit explicite : relecture puis nouvelle commande ; aucun rejeu silencieux', async () => {
  const h = setup({ send: (command, n) => { if (n === 1) throw new ApiError(409); return { id: 'list', revision: 8, items: [] }; } });
  await h.queue.load(); await h.queue.enqueue(intent('Pain')); await flush();
  assert.equal(h.calls.length, 1); assert.equal(h.state().entries[0].rejected, true);
  h.setResource({ id: 'list', revision: 7, items: [] });
  await h.queue.resume();
  assert.notEqual(h.calls[0].key, h.calls[1].key); assert.equal(h.calls[1].body.expected_revision, 7);
});

test('deux ajouts favoris conservent les items précédemment confirmés', async () => {
  const h = setup({ send: command => ({ id: 'list', revision: command.body.expected_revision + 1, items: command.body.items }) });
  await h.queue.load();
  for (const id of ['a', 'b']) await h.queue.enqueue({ ...intent(id), method: 'PATCH', body: { items: [{ id, name: id }] } });
  await flush(); await flush();
  assert.deepEqual(h.calls[1].body.items.map(item => item.id), ['a', 'b']);
});

test('un ancien écran ne publie aucune réponse tardive ; la commande reste récupérable', async () => {
  let finish;
  const h = setup({ send: () => new Promise(resolve => { finish = resolve; }) });
  await h.queue.load(); await h.queue.enqueue(intent('Pain')); await flush();
  h.queue.dispose(); finish({ id: 'list', revision: 3, items: [] }); await flush();
  assert.equal(h.accepted.length, 0); assert.equal(h.storage().length, 1);
});

test('un échec de sauvegarde locale ne lance aucun appel serveur', async () => {
  const h = setup({ write: () => { throw new Error('Stockage indisponible'); } });
  await h.queue.load(); assert.equal(await h.queue.enqueue(intent('Pain')), false);
  assert.equal(h.calls.length, 0); assert.equal(h.state().paused, true);
});

test('un retrait est accepté pendant l’enregistrement et conserve sa clé après une réponse perdue', async () => {
  let fail;
  const h = setup({ send: (command, n) => n === 1 ? new Promise((_, reject) => { fail = reject; }) : { id: 'list', revision: 3, items: [] } });
  await h.queue.load();
  const remove = { ...intent('Saumon'), label: 'Saumon', method: 'PATCH', path: '/api/v1/shopping-lists/list/items/salmon', body: { expected_revision: 2, removed: true, refresh_prices: true } };
  assert.equal(await h.queue.enqueue(remove), true); await flush();
  assert.equal(h.state().busy, true); assert.equal(h.storage()[0].intent.label, 'Saumon');
  fail(new Error('Réseau')); await flush();
  await h.queue.resume();
  assert.deepEqual(h.calls[0], h.calls[1]); assert.equal(h.storage().length, 0);
});
