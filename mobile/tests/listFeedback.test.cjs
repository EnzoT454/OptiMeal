const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function feedback() {
  const slots = [], effects = [], timers = new Map();
  let cursor = 0, sequence = 0, scope = 'alice:list';
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../components/lists/ListFeedback.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports,
    setTimeout(fn, delay) { const id = ++sequence; timers.set(id, { fn, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    require(name) {
      if (name === 'react') return {
        useState(initial) { const i = cursor++; slots[i] ??= { value: initial }; return [slots[i].value, value => { slots[i].value = typeof value === 'function' ? value(slots[i].value) : value; }]; },
        useCallback: fn => fn,
        useEffect(fn, deps) { const i = cursor++; if (!slots[i] || deps.some((value, n) => value !== slots[i].deps[n])) {
          const previous = slots[i]; slots[i] = { deps }; effects.push(() => { previous?.cleanup?.(); slots[i].cleanup = fn(); });
        } },
      };
      if (name === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
      if (name === 'react-native') return { Pressable: 'Pressable', Text: 'Text', View: 'View' };
      return { recipeColors: {}, recipeStyles: {} };
    },
  });
  return { timers, render(nextScope = scope) { scope = nextScope; cursor = 0; const result = exports.useListFeedback(scope); while (effects.length) effects.shift()(); return result; } };
}

test('le retour d’ajout disparaît après deux secondes et peut être fermé au toucher', () => {
  const h = feedback(); h.render().show('Saumon ajouté !');
  assert.equal(h.render().message, 'Saumon ajouté !');
  const timer = [...h.timers.values()][0]; assert.equal(timer.delay, 2000);
  timer.fn(); assert.equal(h.render().message, '');
  h.render().show('Pain ajouté !'); h.render().dismiss(); assert.equal(h.render().message, '');
});

test('un ancien délai ne ferme pas un nouveau retour et un autre compte ne voit pas le précédent', () => {
  const h = feedback(); h.render().show('Saumon ajouté !'); h.render();
  const old = [...h.timers.values()][0];
  h.render().show('Pain ajouté !'); h.render(); old.fn();
  assert.equal(h.render().message, 'Pain ajouté !');
  assert.equal(h.render('bob:list').message, '');
});
