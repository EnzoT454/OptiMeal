const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function charger() {
  const exports = {}, jsx = (type, props) => ({ type, props });
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../components/recipes.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, require(name) {
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === 'react-native') return { View: 'View', StyleSheet: { create: value => value } };
    if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
    if (name === './ui') return { Screen: 'ScrollScreen' };
    return {};
  } });
  return exports;
}

test('RecipeScreen : le footer réserve sa place après le défilement et dans les zones sécurisées latérales', () => {
  const exports = charger();
  const footer = { type: 'Action' }, content = { type: 'Ingredients' };
  const tree = exports.RecipeScreen({ children: content, compact: true, footer });
  assert.deepEqual(Array.from(tree.props.edges), ['top', 'left', 'right']);
  const [scrollArea, footerArea] = tree.props.children;
  assert.equal(scrollArea.props.style.flex, 1);
  assert.equal(scrollArea.props.style.minHeight, 0);
  // La zone qui défile contient l'écran, puis la place (vide ici) d'un bouton flottant facultatif
  const [ecran, flottant] = scrollArea.props.children;
  assert.equal(ecran.type, 'ScrollScreen');
  assert.equal(ecran.props.children, content);
  assert.equal(flottant, false);
  assert.equal(footerArea.props.style.flexShrink, 0);
  assert.equal(footerArea.props.children, footer);
  assert.equal(exports.RecipeScreen({ children: content }).props.children[1], false);
});

test('RecipeScreen : un bouton flottant reste au-dessus du contenu, en bas à droite, sans footer', () => {
  const exports = charger();
  const content = { type: 'Jours' }, pastille = { type: 'Pastille' };
  const scrollRef = { current: null }, onScroll = () => {};
  const tree = exports.RecipeScreen({ children: content, flottant: pastille, scrollRef, onScroll });
  const [scrollArea, footerArea] = tree.props.children;
  const [ecran, flottant] = scrollArea.props.children;
  // Le ScrollView reçoit la référence et le suivi du défilement
  assert.equal(ecran.props.scrollRef, scrollRef);
  assert.equal(ecran.props.onScroll, onScroll);
  // Le bouton est posé par-dessus, hors de la zone qui défile
  assert.equal(flottant.props.children, pastille);
  assert.equal(flottant.props.style.position, 'absolute');
  assert.equal(flottant.props.style.right, 16);
  assert.equal(flottant.props.style.bottom, 16);
  assert.equal(flottant.props.pointerEvents, 'box-none');
  assert.equal(footerArea, false);
});