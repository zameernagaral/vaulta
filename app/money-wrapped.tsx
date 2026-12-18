import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { BottomSheet } from '../src/components/BottomSheet';
import {
  WrappedBevelKeycap,
  WrappedCardDeck,
  WrappedEmptyState3D,
  WrappedProgressBar,
  WrappedSectionTransition,
  WrappedToastBanner,
  useWrappedGyroTilt,
} from '../src/components/MoneyWrapped3D';
import { AppCard } from '../src/components/kit';
import { Label, Problem, Skeleton } from '../src/components/ui';
import { localDate, month, type Entry } from '../src/services/model';
import { useLedger } from '../src/services/navigation';
import {
  getWrappedReminder,
  setWrappedReminder,
  wrappedReminderHelp,
} from '../src/services/reminders';
import {
  defaultWrappedPeriod,
  formatMonthLabel,
  shiftPeriod,
  summarizeWrapped,
} from '../src/services/wrapped';
import { type as typeTokens, useColors } from '../src/theme/tokens';

type TxItem = { id: string; data: Entry };

export default function MoneyWrappedScreen() {
  const c = useColors();
  const ledger = useLedger();
  const params = useLocalSearchParams<{ period?: string }>();
  const today = localDate();
  const currentMonth = today.slice(0, 7);

  const initialPeriod = useMemo(() => {
    const parsed = month.safeParse(params.period);
    if (parsed.success) return parsed.data;
    return defaultWrappedPeriod(ledger.cache.period, today);
  }, [ledger.cache.period, params.period, today]);

  const [targetPeriod, setTargetPeriod] = useState(initialPeriod);
  const [activeIndex, setActiveIndex] = useState(0);
  const [reloadTick, setReloadTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [records, setRecords] = useState<TxItem[]>([]);
  const [previousRecords, setPreviousRecords] = useState<TxItem[] | null>(null);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { tiltX, tiltY } = useWrappedGyroTilt(true);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const showToast = useCallback((text: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(text);
    toastTimer.current = setTimeout(() => setToast(''), 2600);
  }, []);

  useEffect(() => {
    let active = true;
    void getWrappedReminder(ledger.cache.uid)
      .then((on) => {
        if (active) setReminderEnabled(on);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ledger.cache.uid]);

  useEffect(() => {
    let live = true;
    const prevPeriod = shiftPeriod(targetPeriod, -1);

    async function load() {
      setLoading(true);
      setLoadError('');

      const fetchMonth = async (period: string): Promise<TxItem[]> => {
        if (typeof ledger.monthTransactions === 'function') {
          return ledger.monthTransactions(period);
        }
        if (period === ledger.cache.period) {
          return ledger.cache.list('transactions').map((r) => ({ id: r.id, data: r.data }));
        }
        throw Error('Reconnect');
      };

      try {
        const currentRows = await fetchMonth(targetPeriod);
        let prevRows: TxItem[] | null = null;
        try {
          prevRows = await fetchMonth(prevPeriod);
        } catch {
          prevRows = null;
        }
        if (!live) return;
        setRecords(currentRows);
        setPreviousRecords(prevRows);
        setActiveIndex(0);
      } catch {
        if (!live) return;
        setRecords([]);
        setPreviousRecords(null);
        setLoadError(`Could not load ${formatMonthLabel(targetPeriod)}. Connect and tap Retry.`);
      } finally {
        if (live) setLoading(false);
      }
    }

    void load();
    return () => {
      live = false;
    };
  }, [ledger, reloadTick, targetPeriod]);

  const summary = useMemo(() => {
    const accounts = ledger.cache.list('accounts');
    const rawCats = ledger.cache.list('categories');
    const redirects = new Map(rawCats.map((item) => [item.id, item.data.redirect]));
    const resolve = (id: string) => {
      let cur = id;
      for (let i = 0; i < rawCats.length; i += 1) {
        const target = redirects.get(cur);
        if (!target) break;
        cur = target;
      }
      return cur;
    };
    const catNames = new Map(rawCats.map((item) => [item.id, item.data.name]));
    const accNames = new Map(accounts.map((item) => [item.id, item.data.name]));

    return summarizeWrapped({
      period: targetPeriod,
      today,
      records,
      previousRecords,
      resolve,
      category: (id) => (id ? (catNames.get(resolve(id)) ?? 'Other') : 'Transfer'),
      account: (id) => (id ? (accNames.get(id) ?? 'Archived') : 'Archived'),
    });
  }, [ledger.cache, previousRecords, records, targetPeriod, today]);

  const canGoForward = targetPeriod < currentMonth;
  const monthLabel =
    targetPeriod === currentMonth
      ? `${formatMonthLabel(targetPeriod)} · In progress`
      : formatMonthLabel(targetPeriod);

  function closeSheet() {
    Keyboard.dismiss();
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/records');
  }

  function stepMonth(by: number) {
    const next = shiftPeriod(targetPeriod, by);
    if (next > currentMonth) return;
    void Haptics.selectionAsync().catch(() => {});
    setTargetPeriod(next);
  }

  async function handleToggleReminder() {
    if (reminderBusy) return;
    setError('');
    setReminderBusy(true);
    const next = !reminderEnabled;
    try {
      const enabled = await setWrappedReminder(ledger.cache.uid, next, true);
      setReminderEnabled(enabled);
      if (enabled) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        showToast('Monthly alert on for the 1st at 9:00 AM.');
      } else {
        void Haptics.selectionAsync().catch(() => {});
        showToast('Monthly alert off.');
      }
    } catch (err) {
      wrappedReminderHelp(err);
      setError('Could not update alert. Check notification permissions.');
    } finally {
      setReminderBusy(false);
    }
  }

  return (
    <BottomSheet
      title="Money Wrapped"
      expanded
      footer={
        <View style={styles.footer}>
          <Problem text={error} />
          <WrappedToastBanner message={toast} />
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel={
              reminderEnabled ? '1st-of-month alert: On' : '1st-of-month alert: Off'
            }
            accessibilityState={{ checked: reminderEnabled, disabled: reminderBusy }}
            disabled={reminderBusy}
            onPress={() => void handleToggleReminder()}
            style={styles.alertSwitch}
          >
            <View
              style={[
                styles.alertDot,
                { backgroundColor: reminderEnabled ? c.champagne : c.edge },
              ]}
            />
            <Text style={[typeTokens.hint, { color: reminderEnabled ? c.champagne : c.secondary }]}>
              {reminderEnabled ? '1st-of-month alert: On' : '1st-of-month alert: Off'}
            </Text>
          </Pressable>
        </View>
      }
    >
      <WrappedSectionTransition delay={0}>
        <View style={styles.monthStrip}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            onPress={() => stepMonth(-1)}
            style={styles.monthArrow}
          >
            <Text style={[typeTokens.title, { color: c.secondary }]}>‹</Text>
          </Pressable>
          <Text style={[typeTokens.body, { color: c.ink, fontWeight: '600' }]}>{monthLabel}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            accessibilityState={{ disabled: !canGoForward }}
            disabled={!canGoForward}
            onPress={() => stepMonth(1)}
            style={[styles.monthArrow, !canGoForward && { opacity: 0.3 }]}
          >
            <Text style={[typeTokens.title, { color: c.secondary }]}>›</Text>
          </Pressable>
        </View>
      </WrappedSectionTransition>

      {loading ? (
        <WrappedSectionTransition delay={60}>
          <Skeleton />
        </WrappedSectionTransition>
      ) : loadError ? (
        <WrappedSectionTransition delay={60}>
          <AppCard>
            <Label heading>Offline or uncached</Label>
            <Label small>{loadError}</Label>
            <WrappedBevelKeycap
              label="Retry"
              tone="primary"
              onPress={() => setReloadTick((n) => n + 1)}
            />
          </AppCard>
        </WrappedSectionTransition>
      ) : !summary.hasActivity ? (
        <WrappedSectionTransition delay={60}>
          <WrappedEmptyState3D
            periodLabel={summary.periodLabel}
            onLogEntry={() => router.push('/quick-add')}
            onPrevMonth={() => stepMonth(-1)}
          />
        </WrappedSectionTransition>
      ) : (
        <WrappedSectionTransition delay={70} style={styles.deckSection}>
          <WrappedProgressBar
            activeIndex={activeIndex}
            onSelect={(index) => {
              if (index === activeIndex) return;
              void Haptics.selectionAsync().catch(() => {});
              setActiveIndex(index);
            }}
          />
          <WrappedCardDeck
            summary={summary}
            activeIndex={activeIndex}
            onSelectIndex={setActiveIndex}
            onDone={closeSheet}
            tiltX={tiltX}
            tiltY={tiltY}
          />
        </WrappedSectionTransition>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  monthStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  monthArrow: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckSection: {
    gap: 8,
  },
  footer: {
    gap: 6,
    paddingTop: 4,
    alignItems: 'center',
  },
  alertSwitch: {
    minHeight: 48,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  alertDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
