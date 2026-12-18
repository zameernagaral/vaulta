import { useMemo, useState } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { BottomSheet } from '../src/components/BottomSheet';
import {
  BurnRateHero3D,
  PaceCategoryCard,
  PaceEmptyChrono3D,
  PaceSectionTransition,
} from '../src/components/BurnRatePace3D';
import { EmptyState } from '../src/components/kit';
import { Choices, editor } from '../src/components/ui';
import type { PaceItem } from '../src/services/burnRate';
import { useLedger, useSession } from '../src/services/navigation';
import { view } from '../src/services/summary';

type PaceFilter = 'all' | 'fast' | 'on-track';

export default function BurnRateScreen() {
  const ledger = useLedger();
  const session = useSession();
  const [filter, setFilter] = useState<PaceFilter>('all');

  const summary = useMemo(() => view(ledger.cache), [ledger, session]);
  const { burnRate } = summary;
  const { clock, overall, categories, hotCategories, onTrackCount, fastCount } = burnRate;

  const visibleItems: PaceItem[] =
    filter === 'all'
      ? categories
      : filter === 'fast'
        ? hotCategories
        : categories.filter((item) => item.status === 'on-track');

  const handleFilterChange = (next: string) => {
    void Haptics.selectionAsync().catch(() => {});
    setFilter(next as PaceFilter);
  };

  return (
    <BottomSheet title="Burn-rate pace" expanded>
      {!overall ? (
        <View style={{ gap: 16 }}>
          <PaceEmptyChrono3D size={92} />
          <EmptyState
            title="No budgets to pace"
            message="Set category limits to track your monthly burn rate."
            action={{
              label: 'Set budgets',
              onPress: () => router.navigate('/budgets'),
            }}
          />
        </View>
      ) : (
        <>
          <BurnRateHero3D
            overall={overall}
            clock={clock}
            fastCount={fastCount}
            onTrackCount={onTrackCount}
          />

          <Choices
            items={[
              ['all', `All (${categories.length})`],
              ['fast', `Fast (${fastCount})`],
              ['on-track', `On pace (${onTrackCount})`],
            ]}
            value={filter}
            onChange={handleFilterChange}
          />

          <PaceSectionTransition key={filter}>
            {!visibleItems.length ? (
              <View style={{ gap: 16 }}>
                <PaceEmptyChrono3D size={84} celebrate={filter === 'fast'} />
                <EmptyState
                  title={filter === 'fast' ? 'All categories on pace' : 'No categories match'}
                  message={
                    filter === 'fast'
                      ? 'Every budgeted category is keeping pace with the month.'
                      : 'Switch filters to inspect your category burn rates.'
                  }
                />
              </View>
            ) : (
              <View style={{ gap: 12 }}>
                {visibleItems.map((item, index) => (
                  <PaceCategoryCard
                    key={item.id}
                    item={item}
                    clock={clock}
                    index={index}
                    onAdjustLimit={(id) => editor('budgets', '', id)}
                  />
                ))}
              </View>
            )}
          </PaceSectionTransition>
        </>
      )}
    </BottomSheet>
  );
}
