const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const tick = () => new Promise(setImmediate);

function row(options = {}) {
  const slots = [], effects = [], commands = [], animations = [], changes = [], toasts = [];
  let cursor = 0, gesture, value = 0;
  const list = { id: 'list-a', name: 'Mes courses', revision: 6 };
  // favoriteTemplate : la liste favorite déjà créée à partir de cette liste (cœur plein), ou null
  const props = { list, pinned: false, pinsReady: true, open: false, favoriteTemplate: options.favoriteTemplate ?? null, onOpen: () => changes.push('open'),
    onReveal: open => { props.open = open; }, onFavoriteAdded: () => changes.push('favorite'), onChanged: () => changes.push('lists'), onPinsChanged: () => changes.push('pins') };
  const jsx = (type, props) => ({ type, props: props ?? {} });
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../components/lists/SwipeableListRow.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, require(name) {
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === 'react') return {
      useState(initial) { const i = cursor++; slots[i] ??= { value: typeof initial === 'function' ? initial() : initial }; return [slots[i].value, v => { slots[i].value = v; }]; },
      useMemo(fn) { cursor++; return fn(); },
      useEffect(fn, deps) { const i = cursor++; if (!slots[i] || deps.some((v, n) => v !== slots[i].deps[n])) { slots[i] = { deps }; effects.push(fn); } },
    };
    if (name === 'react-native') return { Platform: { OS: options.platform ?? 'ios' }, View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', Modal: 'Modal',
      Animated: { View: 'Animated', Value: class { setValue(v) { value = v; } stopAnimation() {} interpolate(config) { return { interpolation: config }; } }, timing: (_, config) => ({ start() { animations.push(config); } }) },
      PanResponder: { create(config) { gesture = config; return { panHandlers: {} }; } } };
    if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeArea' };
    if (name.includes('@expo/vector-icons')) return { __esModule: true, default: 'Icon' };
    if (name.endsWith('/recipes')) return { RecipeButton: 'Button', recipeColors: { warning: 'red' }, recipeStyles: {} };
    if (name.endsWith('/ListSummaryRow')) return { __esModule: true, default: 'Summary' };
    // Message en bas de l'écran (« Ajoutée à tes favoris · Annuler ») : on garde chaque message affiché
    if (name.endsWith('/Toast')) return { useToast: () => toast => toasts.push(toast) };
    if (name.endsWith('/shoppingLists')) return { listsPath: '/api/v1/shopping-lists', listCommand: (path, body, method = 'POST') => ({ key: 'new-key', path, body, method }) };
    if (name.endsWith('/shoppingAccess')) return { pinsPath: '/api/v1/shopping-list-pins' };
    if (name.endsWith('/shoppingReuse')) return { templatesPath: '/api/v1/shopping-list-templates' };
    if (name.endsWith('/useListCommand')) return { useListCommand: scope => {
      const pending = options.pending?.scope === scope ? options.pending.command : null;
      return { ready: true, locked: !!pending, busy: false, pending, error: options.error ?? '',
        async run(command) { commands.push({ scope, command }); return options.fail ? null : { deleted: true, id: 'saved', list_ids: command.body.pinned === false ? [] : [list.id], already_saved: options.alreadySaved ?? false }; } };
    } };
    throw new Error(name);
  } });
  function nodes(tree) {
    if (!tree || typeof tree !== 'object' || (tree.type === 'Modal' && !tree.props.visible)) return [];
    if (Array.isArray(tree)) return tree.flatMap(nodes);
    return [tree, ...nodes(tree.props?.children)];
  }
  const render = () => { cursor = 0; const tree = exports.default(props); effects.splice(0).forEach(fn => fn()); return nodes(tree); };
  return { props, commands, animations, changes, toasts, render, get gesture() { return gesture; }, get value() { return value; },
    button: label => render().find(n => n.props.accessibilityLabel === label || n.props.title === label) };
}

test('glissement : préserver le défilement vertical et ne jamais exécuter une action au geste', () => {
  const h = row(); h.render();
  assert.equal(h.gesture.onMoveShouldSetPanResponder(null, { dx: -15, dy: 40 }), false);
  assert.equal(h.gesture.onMoveShouldSetPanResponder(null, { dx: -90, dy: 5 }), true);
  h.gesture.onPanResponderMove(null, { dx: -400 }); assert.equal(h.value, -204);
  h.gesture.onPanResponderRelease(null, { dx: -90 }); assert.equal(h.props.open, true);
  assert.equal(h.commands.length, 0);
  h.render(); h.gesture.onPanResponderRelease(null, { dx: 80 }); assert.equal(h.props.open, false);
});

test('actions accessibles au toucher sans glissement et ouverture du bon détail', () => {
  const h = row();
  h.render().find(n => n.type === 'Summary').props.onPress(); assert.deepEqual(h.changes, ['open']);
  // Appui long : ferme le glissement et ouvre les options textuelles.
  h.props.open = true;
  h.render().find(n => n.type === 'Summary').props.onLongPress(); assert.equal(h.props.open, false);
  assert.deepEqual(h.render().filter(n => n.type === 'Button').map(n => n.props.title),
    ['Ouvrir la liste', 'Épingler sur Accueil', 'Enregistrer dans les listes favorites', 'Supprimer', 'Fermer']);
  assert.equal(h.commands.length, 0);
  h.button('Fermer').props.onPress(); assert.equal(h.button('Ouvrir la liste'), undefined);
  assert.deepEqual(h.changes, ['open']);
});

test('« ⋯ » : menu en bas avec les mêmes mots que la page de la liste, sans écrire tant qu’on ne choisit rien', async () => {
  const h = row();
  assert.equal(h.button('Ouvrir la liste'), undefined);                 // menu fermé au départ
  h.button('Options pour Mes courses').props.onPress();
  assert.deepEqual(h.render().filter(n => n.type === 'Button').map(n => n.props.title),
    ['Ouvrir la liste', 'Épingler sur Accueil', 'Enregistrer dans les listes favorites', 'Supprimer', 'Fermer']);
  assert.equal(h.commands.length, 0);
  h.button('Ouvrir la liste').props.onPress(); assert.deepEqual(h.changes, ['open']);
  assert.equal(h.button('Fermer'), undefined);                          // le menu s'est refermé
  // « Supprimer » du menu passe par la même confirmation
  h.button('Options pour Mes courses').props.onPress();
  h.render().find(n => n.type === 'Button' && n.props.title === 'Supprimer').props.onPress();
  assert.equal(h.commands.length, 0);
  assert.ok(h.render().some(n => n.props.children === 'Supprimer cette liste ?'));
});

test('cœur : créer un modèle avec révision, sans prix ni achats et conserver la liste', async () => {
  const h = row(); h.props.open = true;
  h.button('Enregistrer Mes courses dans les listes favorites').props.onPress(); await tick();
  assert.equal(h.commands.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(h.commands[0].command.body)), {
    source_list_id: 'list-a', source_revision: 6, name: 'Mes courses', include_choices: false,
  });
  assert.equal(h.commands[0].command.path, '/api/v1/shopping-list-templates');
  assert.deepEqual(h.changes, ['lists', 'favorite']);
  assert.equal(h.render().some(n => String(n.props.accessibilityLabel).includes('Fermer le message')), false);
  // Message « Ajoutée à tes favoris » ; Annuler retire la favorite qui vient d'être créée, sans nouveau message
  assert.equal(h.toasts.length, 1); assert.equal(h.toasts[0].message, 'Ajoutée à tes favoris');
  h.toasts[0].annuler(); await tick();
  assert.equal(h.commands[1].command.method, 'DELETE');
  assert.equal(h.commands[1].command.path, '/api/v1/shopping-list-templates/saved');
  assert.equal(h.toasts.length, 1);
});

test('cœur plein : déjà en favori, un appui retire la favorite au lieu d’en créer une copie', async () => {
  const h = row({ favoriteTemplate: { id: 'tpl-1', revision: 3, name: 'Mes courses' } }); h.props.open = true;
  assert.equal(h.button('Enregistrer Mes courses dans les listes favorites'), undefined);
  const heart = h.button('Retirer Mes courses des listes favorites');
  assert.equal(heart.props.accessibilityState.selected, true);
  heart.props.onPress(); await tick();
  assert.equal(h.commands.length, 1);
  assert.equal(h.commands[0].command.method, 'DELETE');
  assert.equal(h.commands[0].command.path, '/api/v1/shopping-list-templates/tpl-1');
  assert.equal(h.commands[0].command.body.expected_revision, 3);
  assert.deepEqual(h.changes, ['lists']);                               // pas de point « nouvelle favorite »
  assert.equal(h.toasts[0].message, 'Retirée de tes favoris');
  // Annuler recrée la favorite à partir de la même liste
  h.toasts[0].annuler(); await tick();
  assert.equal(h.commands[1].command.path, '/api/v1/shopping-list-templates');
  assert.equal(h.commands[1].command.body.source_list_id, 'list-a');
});

test('favori déjà sauvegardé côté serveur : feedback sans annoncer une nouvelle favorite', async () => {
  const h = row({ alreadySaved: true }); h.props.open = true;
  h.button('Enregistrer Mes courses dans les listes favorites').props.onPress(); await tick();
  assert.equal(h.commands.length, 1);
  assert.deepEqual(h.changes, ['lists']);
  assert.equal(h.toasts[0].message, 'Cette liste est déjà dans vos favoris.');
  assert.equal(h.toasts[0].annuler, undefined);
});

test('épinglage : ne modifier que la cible et permettre le retrait', async () => {
  const h = row(); h.props.open = true;
  h.button('Épingler Mes courses sur l’Accueil').props.onPress(); await tick();
  assert.equal(h.commands[0].command.path, '/api/v1/shopping-list-pins/list-a');
  assert.equal(h.commands[0].command.body.pinned, true);
  assert.equal(h.toasts[0].message, 'Épinglée sur l’Accueil');
  assert.equal(h.toasts[0].icone, 'pin');
  h.props.pinned = true; h.props.open = true;
  h.button('Désépingler Mes courses de l’Accueil').props.onPress(); await tick();
  assert.equal(h.commands[1].command.body.pinned, false);
  assert.deepEqual(h.changes, ['pins', 'pins']);
  assert.equal(h.toasts[1].message, 'Retirée de l’Accueil');
  h.toasts[1].annuler(); await tick();
  assert.equal(h.commands[2].command.body.pinned, true);
  assert.equal(h.toasts.length, 2);

});

test('suppression : confirmation obligatoire, annulation sans écriture, puis commande révisionnée', async () => {
  const h = row(); h.props.open = true;
  h.button('Supprimer Mes courses').props.onPress();
  assert.equal(h.commands.length, 0);
  h.button('Annuler').props.onPress(); assert.equal(h.button('Supprimer'), undefined);
  h.button('Supprimer Mes courses').props.onPress();
  h.button('Supprimer').props.onPress(); await tick();
  assert.equal(h.commands[0].command.method, 'DELETE');
  assert.equal(h.commands[0].command.body.expected_revision, 6);
  assert.deepEqual(h.changes, ['lists', 'pins']);
});

test('refus et réponse incertaine : conserver la ligne, reprendre exactement la commande', async () => {
  const command = { key: 'lost-key', path: '/api/v1/shopping-lists/list-a', method: 'DELETE', body: { expected_revision: 4 } };
  const h = row({ fail: true, pending: { scope: 'delete:list-a', command } });
  h.button('Reprendre l’enregistrement').props.onPress(); await tick();
  assert.equal(h.commands[0].command, command);
  assert.deepEqual(h.changes, []);
});

for (const platform of ['web', 'ios', 'android']) {
  test(`animations des listes sur ${platform} : moteur adapté pour ouverture, geste et interruption`, () => {
    const h = row({ platform }); h.render();
    h.gesture.onPanResponderRelease(null, { dx: -90 });
    h.render();
    h.gesture.onPanResponderTerminate();
    assert.equal(h.animations.length, 4);
    for (const animation of h.animations) assert.equal(animation.useNativeDriver, platform !== 'web');
  });
}

test('épinglage refusé : aucun message de succès ni changement confirmé', async () => {
  const h = row({ fail: true }); h.props.open = true;
  h.button('Épingler Mes courses sur l’Accueil').props.onPress(); await tick();
  assert.deepEqual(h.toasts, []); assert.deepEqual(h.changes, []);
});
