const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function menuAnimation(platform, visible) {
  const animations = [], exports = {};
  const jsx = (type, props) => ({ type, props });
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../components/MenuCompte.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, require(name) {
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === 'react') return {
      useEffect: fn => fn(), useRef: value => ({ current: value }), useState: value => [value, () => {}],
    };
    if (name === 'react-native') return {
      Platform: { OS: platform }, StyleSheet: { create: value => value },
      Animated: { Value: class { setValue() {} }, timing: (_, config) => ({ start: () => animations.push(config) }) },
    };
    if (name === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) };
    if (name.includes('@expo/vector-icons')) return { __esModule: true, default: 'Icon' };
    if (name.endsWith('AuthContext')) return { useAuth: () => ({ session: null }) };
    if (name.endsWith('/recipes')) return { recipeColors: {} };
    if (name.endsWith('/api') || name.endsWith('/supabase')) return {};
    throw new Error(name);
  } });
  exports.default({ visible, onFermer() {}, sections: [] });
  return animations;
}

for (const platform of ['web', 'ios', 'android']) {
  test(`menu du compte sur ${platform} : animer seulement à l’ouverture avec le moteur adapté`, () => {
    assert.equal(menuAnimation(platform, false).length, 0);
    const animations = menuAnimation(platform, true);
    assert.equal(animations.length, 1);
    assert.equal(animations[0].toValue, 0);
    assert.equal(animations[0].useNativeDriver, platform !== 'web');
  });
}
