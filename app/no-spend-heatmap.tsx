import { useMemo, useState } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { BottomSheet } from '../src/components/BottomSheet';
import {
  HeatmapDayDetail,
  HeatmapEmptyCalendar3D,
  HeatmapGrid,
  HeatmapHeroCard,
  HeatmapSectionTransition,
  type HeatmapFilter,
} from '../src/components/NoSpendHeatmap';
import { AppButton, AppCard, EmptyState } from '../src/components/kit';
import { Choices, Label, Row } from '../src/components/ui';
import type { HeatmapDay } from '../src/services/heatmap';
import { useLedger, useSession } from '../src/services/navigation';
import { view } from '../src/services/summary';

export default function NoSpendHeatmapScreen() {
  const ledger = useLedger();
  const session = useSession();

  const summary = useMemo(() => view(ledger.cache), [ledger, session]);
  const { heatmap, records } = summary;

  const todayDay = useMemo(() => heatmap.days.find((d) => d.isToday), [heatmap]);

  const defaultDate = useMemo(() => {
    if (todayDay) return todayDay.date;
    if (heatmap.elapsedDays > 0) {
      return heatmap.days[heatmap.elapsedDays - 1]?.date ?? heatmap.days[0]?.date ?? '';
    }
    return heatmap.days[0]?.date ?? '';
  }, [heatmap, todayDay]);

  const [selectedDate, setSelectedDate] = useState<string>(defaultDate);
  const [filter, setFilter] = useState<HeatmapFilter>('all');

  const activeDate = heatmap.days.some((d) => d.date === selectedDate)
    ? selectedDate
    : defaultDate;
  const dayIndex = Math.max(
    0,
    heatmap.days.findIndex((d) => d.date === activeDate),
  );
  const selectedDay = heatmap.days[dayIndex] ?? heatmap.days[0];
  const canPrev = dayIndex > 0;
  const canNext = dayIndex < heatmap.days.length - 1;
  const showJumpToday = !!todayDay && activeDate !== todayDay.date;

  const handleFilterChange = (next: string) => {
    void Haptics.selectionAsync().catch(() => {});
    setFilter(next as HeatmapFilter);
  };

  const handleSelectDay = (day: HeatmapDay) => {
    void Haptics.selectionAsync().catch(() => {});
    setSelectedDate(day.date);
  };

  const handlePrevDay = () => {
    if (!canPrev) return;
    void Haptics.selectionAsync().catch(() => {});
    setSelectedDate(heatmap.days[dayIndex - 1].date);
  };

  const handleNextDay = () => {
    if (!canNext) return;
    void Haptics.selectionAsync().catch(() => {});
    setSelectedDate(heatmap.days[dayIndex + 1].date);
  };

  const handleJumpToday = () => {
    if (!todayDay) return;
    void Haptics.selectionAsync().catch(() => {});
    setSelectedDate(todayDay.date);
  };

  return (
    <BottomSheet title="No-spend heatmap" expanded>
      {heatmap.elapsedDays === 0 ? (
        <View style={{ gap: 16 }}>
          <HeatmapEmptyCalendar3D size={92} />
          <EmptyState
            title="Month hasn't started"
            message={`No-spend tracking for ${heatmap.period} begins on day 1.`}
          />
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <HeatmapHeroCard heatmap={heatmap} />

          {heatmap.dailyLimitPaise === null && (
            <AppCard>
              <Row>
                <View style={{ flex: 1, gap: 2 }}>
                  <Label heading>Set a monthly budget</Label>
                  <Label small>Add category budgets to highlight over-limit days in coral.</Label>
                </View>
                <AppButton
                  label="Set budgets"
                  onPress={() => router.navigate('/budgets')}
                />
              </Row>
            </AppCard>
          )}

          <Choices
            items={[
              ['all', 'All'],
              ['no-spend', `₹0 (${heatmap.noSpendCount})`],
              ['within-limit', `Within (${heatmap.withinLimitCount})`],
              ['over-limit', `Over (${heatmap.overLimitCount})`],
            ]}
            value={filter}
            onChange={handleFilterChange}
          />

          {filter === 'over-limit' && heatmap.overLimitCount === 0 && (
            <HeatmapSectionTransition>
              <AppCard>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <HeatmapEmptyCalendar3D size={64} celebrate />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Label heading>Zero over-limit days</Label>
                    <Label small>Every day this month stayed at or below your daily limit.</Label>
                  </View>
                </View>
              </AppCard>
            </HeatmapSectionTransition>
          )}

          <HeatmapGrid
            heatmap={heatmap}
            selectedDate={activeDate}
            filter={filter}
            onSelectDay={handleSelectDay}
          />

          <HeatmapDayDetail
            day={selectedDay}
            records={records}
            summary={summary}
            onPrevDay={handlePrevDay}
            onNextDay={handleNextDay}
            onJumpToday={handleJumpToday}
            canPrev={canPrev}
            canNext={canNext}
            showJumpToday={showJumpToday}
          />
        </View>
      )}
    </BottomSheet>
  );
}
