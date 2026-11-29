const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

test('RecipeScreen : le footer réserve sa place après le défilement et dans les zones sécurisées latérales', () => {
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
  const footer = { type: 'Action' }, content = { type: 'Ingredients' };
  const tree = exports.RecipeScreen({ children: content, compact: true, footer });
  assert.deepEqual(Array.from(tree.props.edges), ['top', 'left', 'right']);
  const [scrollArea, footerArea] = tree.props.children;
  assert.equal(scrollArea.props.style.flex, 1);
  assert.equal(scrollArea.props.style.minHeight, 0);
  assert.equal(scrollArea.props.children.type, 'ScrollScreen');
  assert.equal(scrollArea.props.children.props.children, content);
  assert.equal(footerArea.props.style.flexShrink, 0);
  assert.equal(footerArea.props.children, footer);
  assert.equal(exports.RecipeScreen({ children: content }).props.children[1], false);
});
