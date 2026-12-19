import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { BottomSheet } from '../src/components/BottomSheet';
import {
  HeatmapBevelButton,
  HeatmapDayDetail,
  HeatmapEmptyCalendar3D,
  HeatmapFilterBar,
  HeatmapGrid,
  HeatmapHeroCard,
  HeatmapSectionTransition,
  type HeatmapFilter,
} from '../src/components/NoSpendHeatmap';
import { EmptyState } from '../src/components/kit';
import { Label } from '../src/components/ui';
import type { HeatmapDay } from '../src/services/heatmap';
import { localDate } from '../src/services/model';
import { useLedger, useSession } from '../src/services/navigation';
import { view, type Summary } from '../src/services/summary';
import { type, useColors } from '../src/theme/tokens';

const EMPTY_EXPENSES: Summary['records'] = [];

export default function NoSpendHeatmapScreen() {
  const c = useColors();
  const ledger = useLedger();
  const session = useSession();

  const summary = useMemo(() => view(ledger.cache), [ledger, session]);
  const { heatmap, records } = summary;

  // O(1) pre-indexed lookup maps so tapping days never scans records or dates
  const dayIndexByDate = useMemo(() => {
    const map = new Map<string, number>();
    heatmap.days.forEach((d, idx) => map.set(d.date, idx));
    return map;
  }, [heatmap.days]);

  const expensesByDate = useMemo(() => {
    const map = new Map<string, Summary['records']>();
    for (const r of records) {
      if (r.data.deletedAt || r.data.type !== 'expense') continue;
      const dateKey = localDate(new Date(r.data.occurredAt));
      const list = map.get(dateKey);
      if (list) list.push(r);
      else map.set(dateKey, [r]);
    }
    return map;
  }, [records]);

  const todayDay = useMemo(() => heatmap.days.find((d) => d.isToday), [heatmap.days]);

  const defaultDate = useMemo(() => {
    if (todayDay) return todayDay.date;
    if (heatmap.elapsedDays > 0) {
      return heatmap.days[heatmap.elapsedDays - 1]?.date ?? heatmap.days[0]?.date ?? '';
    }
    return heatmap.days[0]?.date ?? '';
  }, [heatmap.days, heatmap.elapsedDays, todayDay]);

  const [selectedDate, setSelectedDate] = useState<string>(defaultDate);
  const [slideDirection, setSlideDirection] = useState<-1 | 0 | 1>(0);
  const [filter, setFilter] = useState<HeatmapFilter>('all');

  const activeDate = dayIndexByDate.has(selectedDate) ? selectedDate : defaultDate;
  const dayIndex = dayIndexByDate.get(activeDate) ?? 0;
  const dayIndexRef = useRef(dayIndex);
  dayIndexRef.current = dayIndex;

  const selectedDay = heatmap.days[dayIndex] ?? heatmap.days[0];
  const canPrev = dayIndex > 0;
  const canNext = dayIndex < heatmap.days.length - 1;
  const showJumpToday = !!todayDay && activeDate !== todayDay.date;
  const activeDayExpenses = selectedDay
    ? (expensesByDate.get(selectedDay.date) ?? EMPTY_EXPENSES)
    : EMPTY_EXPENSES;

  const handleFilterChange = useCallback((next: HeatmapFilter) => {
    void Haptics.selectionAsync().catch(() => {});
    setFilter(next);
  }, []);

  const handleSelectDay = useCallback(
    (day: HeatmapDay) => {
      void Haptics.selectionAsync().catch(() => {});
      const targetIdx = dayIndexByDate.get(day.date) ?? 0;
      const prevIdx = dayIndexRef.current;
      setSlideDirection(targetIdx > prevIdx ? 1 : targetIdx < prevIdx ? -1 : 0);
      setSelectedDate(day.date);
    },
    [dayIndexByDate],
  );

  const handlePrevDay = useCallback(() => {
    const idx = dayIndexRef.current;
    if (idx <= 0) return;
    void Haptics.selectionAsync().catch(() => {});
    setSlideDirection(-1);
    setSelectedDate(heatmap.days[idx - 1].date);
  }, [heatmap.days]);

  const handleNextDay = useCallback(() => {
    const idx = dayIndexRef.current;
    if (idx >= heatmap.days.length - 1) return;
    void Haptics.selectionAsync().catch(() => {});
    setSlideDirection(1);
    setSelectedDate(heatmap.days[idx + 1].date);
  }, [heatmap.days]);

  const handleJumpToday = useCallback(() => {
    if (!todayDay) return;
    void Haptics.selectionAsync().catch(() => {});
    const todayIdx = dayIndexByDate.get(todayDay.date) ?? 0;
    const prevIdx = dayIndexRef.current;
    setSlideDirection(todayIdx > prevIdx ? 1 : todayIdx < prevIdx ? -1 : 0);
    setSelectedDate(todayDay.date);
  }, [dayIndexByDate, todayDay]);

  const openQuickAdd = useCallback(() => {
    router.push('/quick-add');
  }, []);

  const openBudgets = useCallback(() => {
    router.navigate('/budgets');
  }, []);

  const showFooterAction = heatmap.elapsedDays > 0 && selectedDay?.status !== 'future';

  return (
    <BottomSheet
      title="No-spend heatmap"
      expanded
      footer={
        showFooterAction ? (
          <View style={{ paddingTop: 8 }}>
            <HeatmapBevelButton
              label="Log expense"
              hintLabel="Add a transaction"
              tone="primary"
              onPress={openQuickAdd}
            />
          </View>
        ) : undefined
      }
    >
      {heatmap.elapsedDays === 0 ? (
        <HeatmapSectionTransition>
          <View style={{ gap: 16, paddingVertical: 16 }}>
            <HeatmapEmptyCalendar3D size={96} />
            <EmptyState
              title="Month hasn't started"
              message={`No-spend tracking for ${heatmap.period} begins on day 1.`}
            />
          </View>
        </HeatmapSectionTransition>
      ) : (
        <View style={{ gap: 18 }}>
          <HeatmapHeroCard heatmap={heatmap} />

          {heatmap.dailyLimitPaise === null && (
            <HeatmapSectionTransition delay={25}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderTopWidth: 1,
                  borderBottomWidth: 1,
                  borderColor: c.raised,
                  paddingVertical: 10,
                  gap: 12,
                }}
              >
                <Label small>Set a monthly budget</Label>
                <Pressable
                  accessibilityRole="button"
                  onPress={openBudgets}
                  style={({ pressed }) => ({
                    minHeight: 48,
                    justifyContent: 'center',
                    paddingHorizontal: 8,
                    opacity: pressed ? 0.65 : 1,
                  })}
                >
                  <Text style={[type.hint, { color: c.champagne, fontWeight: '700' }]}>
                    Set budgets →
                  </Text>
                </Pressable>
              </View>
            </HeatmapSectionTransition>
          )}

          <HeatmapSectionTransition delay={40}>
            <View style={{ gap: 10 }}>
              <HeatmapFilterBar
                heatmap={heatmap}
                value={filter}
                onChange={handleFilterChange}
              />

              {filter === 'over-limit' && heatmap.overLimitCount === 0 && (
                <HeatmapSectionTransition>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 10,
                      paddingVertical: 6,
                    }}
                  >
                    <HeatmapEmptyCalendar3D size={44} celebrate />
                    <View style={{ gap: 1 }}>
                      <Label heading>Zero over-limit days</Label>
                      <Label small>Every day stayed within your daily limit.</Label>
                    </View>
                  </View>
                </HeatmapSectionTransition>
              )}

              <HeatmapGrid
                heatmap={heatmap}
                selectedDate={activeDate}
                filter={filter}
                onSelectDay={handleSelectDay}
              />
            </View>
          </HeatmapSectionTransition>

          <HeatmapDayDetail
            day={selectedDay}
            records={records}
            dayExpenses={activeDayExpenses}
            summary={summary}
            onPrevDay={handlePrevDay}
            onNextDay={handleNextDay}
            onJumpToday={handleJumpToday}
            canPrev={canPrev}
            canNext={canNext}
            showJumpToday={showJumpToday}
            slideDirection={slideDirection}
          />
        </View>
      )}
    </BottomSheet>
  );
}
