import { seeds } from '../src/services/model';
import type { Cache } from '../src/services/cache';
import {
  APP_SHORTCUTS,
  buildShortcutRoute,
  buildShortcutUrl,
  getShortcutBannerCopy,
  isShortcutEntryType,
  parseShortcutUrl,
  shortcutForType,
  summarizeShortcutReadiness,
} from '../src/services/shortcuts';

const plugin = require('../plugins/withAndroidAppShortcuts');

function makeCache(rows: readonly { kind: string; id: string; data: Record<string, unknown> }[]): Cache {
  return {
    uid: 'alice',
    period: '2026-12',
    ready: true,
    pendingIds: () => new Set(),
    list: (kind: string) => rows.filter((r) => r.kind === kind),
  } as unknown as Cache;
}

describe('shortcuts service', () => {
  test('exposes the three core static shortcuts with distinct IDs and icons', () => {
    expect(APP_SHORTCUTS.map((s) => s.id)).toEqual([
      'quick_expense',
      'quick_income',
      'quick_transfer',
    ]);
    expect(APP_SHORTCUTS.map((s) => s.type)).toEqual(['expense', 'income', 'transfer']);
    expect(APP_SHORTCUTS.map((s) => s.shortLabel)).toEqual([
      '+ Expense',
      '+ Income',
      'Transfer',
    ]);
    expect(new Set(APP_SHORTCUTS.map((s) => s.iconName)).size).toBe(3);
  });

  test('validates entry types and builds canonical URLs and routes', () => {
    expect(isShortcutEntryType('expense')).toBe(true);
    expect(isShortcutEntryType('income')).toBe(true);
    expect(isShortcutEntryType('transfer')).toBe(true);
    expect(isShortcutEntryType('refund')).toBe(false);
    expect(isShortcutEntryType(undefined)).toBe(false);

    expect(shortcutForType('income').id).toBe('quick_income');
    expect(buildShortcutUrl('expense')).toBe('vaulta://quick-add?type=expense&source=shortcut');
    expect(buildShortcutUrl('transfer', 'MYAPP')).toBe(
      'myapp://quick-add?type=transfer&source=shortcut',
    );
    expect(buildShortcutRoute('income')).toEqual({
      pathname: '/quick-add',
      params: { type: 'income', source: 'shortcut' },
    });
  });

  test('parseShortcutUrl accepts valid shortcut deep links case-insensitively', () => {
    expect(parseShortcutUrl('vaulta://quick-add?type=expense&source=shortcut')).toEqual({
      id: 'quick_expense',
      type: 'expense',
      source: 'shortcut',
    });
    expect(parseShortcutUrl('VAULTA://quick-add?SOURCE=SHORTCUT&TYPE=TRANSFER')).toEqual({
      id: 'quick_transfer',
      type: 'transfer',
      source: 'shortcut',
    });
    expect(parseShortcutUrl('vaulta:///quick-add/?type=income&source=shortcut#top')).toEqual({
      id: 'quick_income',
      type: 'income',
      source: 'shortcut',
    });
  });

  test('parseShortcutUrl rejects malformed, non-shortcut, and UPI URLs', () => {
    expect(parseShortcutUrl(null)).toBeNull();
    expect(parseShortcutUrl('')).toBeNull();
    expect(parseShortcutUrl('https://vaulta.app/quick-add?type=expense&source=shortcut')).toBeNull();
    expect(parseShortcutUrl('vaulta://quick-add?type=expense&source=checkin')).toBeNull();
    expect(parseShortcutUrl('vaulta://quick-add?type=invalid&source=shortcut')).toBeNull();
    expect(parseShortcutUrl('vaulta://upi-quick-fill?text=Paid+180')).toBeNull();
    expect(parseShortcutUrl('vaulta://settings?type=expense&source=shortcut')).toBeNull();
  });

  test('returns concise human banner copy for each type', () => {
    expect(getShortcutBannerCopy('expense')).toEqual({
      title: 'Quick Expense',
      subtitle: 'Opened from Home shortcut',
    });
    expect(getShortcutBannerCopy('income')).toEqual({
      title: 'Quick Income',
      subtitle: 'Opened from Home shortcut',
    });
    expect(getShortcutBannerCopy('transfer')).toEqual({
      title: 'Quick Transfer',
      subtitle: 'Opened from Home shortcut',
    });
  });

  test('summarizeShortcutReadiness reflects seeded, single-account, and empty caches', () => {
    const seededRows = seeds(1);
    const seeded = summarizeShortcutReadiness(makeCache(seededRows));
    expect(seeded.ready).toBe(true);
    expect(seeded.canTransfer).toBe(true);
    expect(seeded.activeAccountsCount).toBeGreaterThanOrEqual(2);
    expect(seeded.defaultAccountName).toBeTruthy();
    expect(seeded.topExpenseCategory).toBeTruthy();
    expect(seeded.topIncomeCategory).toBeTruthy();

    const singleAccountRows = seededRows.filter(
      (r) => r.kind !== 'accounts' || r.id === 'account_1',
    );
    const single = summarizeShortcutReadiness(makeCache(singleAccountRows));
    expect(single.ready).toBe(true);
    expect(single.canTransfer).toBe(false);
    expect(single.activeAccountsCount).toBe(1);

    const empty = summarizeShortcutReadiness(makeCache([]));
    expect(empty).toEqual({
      ready: false,
      activeAccountsCount: 0,
      defaultAccountName: null,
      canTransfer: false,
      topExpenseCategory: null,
      topIncomeCategory: null,
    });
  });
});

describe('withAndroidAppShortcuts config plugin', () => {
  test('generates valid shortcuts.xml with all three intents escaped for XML', () => {
    const xml = plugin.buildShortcutsXml('com.example.vaulta', 'vaulta');
    expect(xml).toContain('android:shortcutId="quick_expense"');
    expect(xml).toContain('android:shortcutId="quick_income"');
    expect(xml).toContain('android:shortcutId="quick_transfer"');
    expect(xml).toContain('android:targetPackage="com.example.vaulta"');
    expect(xml).toContain('android:targetClass="com.example.vaulta.MainActivity"');
    expect(xml).toContain('android:data="vaulta://quick-add?type=expense&amp;source=shortcut"');
    expect(xml).toContain('android:data="vaulta://quick-add?type=income&amp;source=shortcut"');
    expect(xml).toContain('android:data="vaulta://quick-add?type=transfer&amp;source=shortcut"');
  });

  test('generates vector drawables for all three shortcut icons and rejects unknown kinds', () => {
    for (const kind of ['expense', 'income', 'transfer']) {
      const drawable = plugin.buildShortcutDrawableXml(kind);
      expect(drawable).toContain('<vector');
      expect(drawable).toContain('#0B0E14');
      expect(drawable).toContain('#E8C574');
    }
    expect(() => plugin.buildShortcutDrawableXml('other')).toThrow(/Unsupported/);
  });

  test('upsertShortcutsMetaData adds meta-data once and updates idempotently', () => {
    const activity: {
      $: { 'android:name': string };
      'intent-filter': {
        action: { $: { 'android:name': string } }[];
        category: { $: { 'android:name': string } }[];
      }[];
      'meta-data'?: { $: Record<string, string> }[];
    } = {
      $: { 'android:name': '.MainActivity' },
      'intent-filter': [
        {
          action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
          category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
        },
      ],
    };
    const manifest = {
      manifest: {
        application: [{ activity: [activity] }],
      },
    };

    plugin.upsertShortcutsMetaData(manifest);
    plugin.upsertShortcutsMetaData(manifest);

    const meta = activity['meta-data'];
    expect(meta).toHaveLength(1);
    expect(meta?.[0].$).toEqual({
      'android:name': 'android.app.shortcuts',
      'android:resource': '@xml/shortcuts',
    });
  });

  test('exports all six Android string resources', () => {
    expect(plugin.SHORTCUT_STRING_RESOURCES).toHaveLength(6);
    expect(plugin.SHORTCUT_STRING_RESOURCES.map((item: { name: string }) => item.name)).toEqual([
      'shortcut_expense_short',
      'shortcut_expense_long',
      'shortcut_income_short',
      'shortcut_income_long',
      'shortcut_transfer_short',
      'shortcut_transfer_long',
    ]);
  });
});
