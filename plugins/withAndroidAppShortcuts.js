const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withStringsXml,
} = require('@expo/config-plugins');

const DEFAULT_PACKAGE = 'com.zameerabdulkalamnagaral.vaulta';
const DEFAULT_SCHEME = 'vaulta';
const SHORTCUT_META_NAME = 'android.app.shortcuts';
const SHORTCUT_META_RESOURCE = '@xml/shortcuts';

const SHORTCUT_DEFINITIONS = [
  {
    id: 'quick_expense',
    type: 'expense',
    icon: 'ic_shortcut_expense',
    shortKey: 'shortcut_expense_short',
    shortValue: '+ Expense',
    longKey: 'shortcut_expense_long',
    longValue: 'Add Expense',
  },
  {
    id: 'quick_income',
    type: 'income',
    icon: 'ic_shortcut_income',
    shortKey: 'shortcut_income_short',
    shortValue: '+ Income',
    longKey: 'shortcut_income_long',
    longValue: 'Add Income',
  },
  {
    id: 'quick_transfer',
    type: 'transfer',
    icon: 'ic_shortcut_transfer',
    shortKey: 'shortcut_transfer_short',
    shortValue: 'Transfer',
    longKey: 'shortcut_transfer_long',
    longValue: 'New Transfer',
  },
];

const SHORTCUT_STRING_RESOURCES = SHORTCUT_DEFINITIONS.flatMap((def) => [
  { name: def.shortKey, value: def.shortValue },
  { name: def.longKey, value: def.longValue },
]);

function escapeXmlAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildShortcutsXml(packageName = DEFAULT_PACKAGE, scheme = DEFAULT_SCHEME) {
  const pkg = escapeXmlAttr(packageName || DEFAULT_PACKAGE);
  const cleanScheme = escapeXmlAttr((scheme || DEFAULT_SCHEME).trim().toLowerCase());
  const entries = SHORTCUT_DEFINITIONS.map((def) => {
    const dataUri = escapeXmlAttr(`${cleanScheme}://quick-add?type=${def.type}&source=shortcut`);
    return `  <shortcut
    android:shortcutId="${def.id}"
    android:enabled="true"
    android:icon="@drawable/${def.icon}"
    android:shortcutShortLabel="@string/${def.shortKey}"
    android:shortcutLongLabel="@string/${def.longKey}">
    <intent
      android:action="android.intent.action.VIEW"
      android:targetPackage="${pkg}"
      android:targetClass="${pkg}.MainActivity"
      android:data="${dataUri}" />
  </shortcut>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
${entries}
</shortcuts>
`;
}

function buildShortcutDrawableXml(kind) {
  let glyphPaths;
  if (kind === 'expense') {
    glyphPaths = `  <path
    android:pathData="M24,15 L24,33 M17,26 L24,33 L31,26"
    android:strokeColor="#E8C574"
    android:strokeWidth="3"
    android:strokeLineCap="round"
    android:strokeLineJoin="round" />`;
  } else if (kind === 'income') {
    glyphPaths = `  <path
    android:pathData="M24,33 L24,15 M17,22 L24,15 L31,22"
    android:strokeColor="#E8C574"
    android:strokeWidth="3"
    android:strokeLineCap="round"
    android:strokeLineJoin="round" />`;
  } else if (kind === 'transfer') {
    glyphPaths = `  <path
    android:pathData="M14,20 L34,20 M28,15 L34,20 L28,25 M34,28 L14,28 M20,23 L14,28 L20,33"
    android:strokeColor="#E8C574"
    android:strokeWidth="2.8"
    android:strokeLineCap="round"
    android:strokeLineJoin="round" />`;
  } else {
    throw new Error(`Unsupported shortcut drawable kind: ${kind}`);
  }

  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="48dp"
  android:height="48dp"
  android:viewportWidth="48"
  android:viewportHeight="48">
  <path
    android:pathData="M24,2 A22,22 0 1,1 23.99,2 Z"
    android:fillColor="#0B0E14"
    android:strokeColor="#E8C574"
    android:strokeWidth="2" />
  <path
    android:pathData="M12,11 A18,18 0 0,1 36,11"
    android:strokeColor="#FFF2BE"
    android:strokeAlpha="0.55"
    android:strokeWidth="1.2"
    android:strokeLineCap="round" />
${glyphPaths}
</vector>
`;
}

function upsertShortcutsMetaData(androidManifest) {
  const mainActivity = AndroidConfig.Manifest.getMainActivityOrThrow(androidManifest);
  if (!Array.isArray(mainActivity['meta-data'])) {
    mainActivity['meta-data'] = [];
  }
  const existing = mainActivity['meta-data'].find(
    (item) => item && item.$ && item.$['android:name'] === SHORTCUT_META_NAME,
  );
  if (existing) {
    existing.$['android:resource'] = SHORTCUT_META_RESOURCE;
  } else {
    mainActivity['meta-data'].push({
      $: {
        'android:name': SHORTCUT_META_NAME,
        'android:resource': SHORTCUT_META_RESOURCE,
      },
    });
  }
  return androidManifest;
}

function withAndroidAppShortcuts(config) {
  config = withAndroidManifest(config, (mod) => {
    mod.modResults = upsertShortcutsMetaData(mod.modResults);
    return mod;
  });

  config = withStringsXml(config, (mod) => {
    const items = SHORTCUT_STRING_RESOURCES.map(({ name, value }) => ({
      $: { name, translatable: 'false' },
      _: value,
    }));
    mod.modResults = AndroidConfig.Strings.setStringItem(items, mod.modResults);
    return mod;
  });

  config = withDangerousMod(config, [
    'android',
    (mod) => {
      const resDir = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      const xmlDir = path.join(resDir, 'xml');
      const drawableDir = path.join(resDir, 'drawable');
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.mkdirSync(drawableDir, { recursive: true });

      const packageName = mod.android?.package || DEFAULT_PACKAGE;
      const scheme = typeof mod.scheme === 'string' ? mod.scheme : DEFAULT_SCHEME;

      fs.writeFileSync(path.join(xmlDir, 'shortcuts.xml'), buildShortcutsXml(packageName, scheme), 'utf8');
      for (const def of SHORTCUT_DEFINITIONS) {
        fs.writeFileSync(
          path.join(drawableDir, `${def.icon}.xml`),
          buildShortcutDrawableXml(def.type),
          'utf8',
        );
      }
      return mod;
    },
  ]);

  return config;
}

module.exports = withAndroidAppShortcuts;
module.exports.SHORTCUT_DEFINITIONS = SHORTCUT_DEFINITIONS;
module.exports.SHORTCUT_STRING_RESOURCES = SHORTCUT_STRING_RESOURCES;
module.exports.buildShortcutsXml = buildShortcutsXml;
module.exports.buildShortcutDrawableXml = buildShortcutDrawableXml;
module.exports.upsertShortcutsMetaData = upsertShortcutsMetaData;
