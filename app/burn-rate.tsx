import { useCallback, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { BottomSheet } from '../src/components/BottomSheet';
import {
  BurnRateStage3D,
  PaceEmptyChrono3D,
  PaceSectionTransition,
  PaceTargetSwitcher,
  PaceWhatIfKeycaps,
  type StageModel,
} from '../src/components/BurnRatePace3D';
import { AppButton, EmptyState } from '../src/components/kit';
import { Label, editor } from '../src/components/ui';
import { simulateDailyPace, type PaceItem } from '../src/services/burnRate';
import { useLedger, useSession } from '../src/services/navigation';
import { money, view } from '../src/services/summary';

export default function BurnRateScreen() {
  const ledger = useLedger();
  const session = useSession();
  const [selectedId, setSelectedId] = useState<string>('overall');
  const [model, setModel] = useState<StageModel>('gauge');
  const [simDeltaPaise, setSimDeltaPaise] = useState<number>(0);

  const summary = useMemo(() => view(ledger.cache), [ledger, session]);
  const { clock, overall, categories, worstCategory } = summary.burnRate;

  const targets: PaceItem[] = useMemo(
    () => (overall ? [overall, ...categories] : []),
    [categories, overall],
  );

  const activeItem = useMemo(
    () => targets.find((t) => t.id === selectedId) ?? overall,
    [overall, selectedId, targets],
  );

  const sim = useMemo(
    () =>
      activeItem && simDeltaPaise !== 0
        ? simulateDailyPace(activeItem, clock, simDeltaPaise)
        : null,
    [activeItem, clock, simDeltaPaise],
  );

  const selectTarget = useCallback((id: string) => {
    setSelectedId(id);
    setSimDeltaPaise(0);
  }, []);

  const handleFlipModel = useCallback(() => {
    setModel((prev) => (prev === 'gauge' ? 'hourglass' : 'gauge'));
  }, []);

  const handleAdjustSim = useCallback((delta: number) => {
    setSimDeltaPaise((prev) => prev + delta);
  }, []);

  const handleResetSim = useCallback(() => {
    setSimDeltaPaise(0);
  }, []);

  const isCategory = activeItem !== null && activeItem.id !== 'overall';

  const footer = !overall || !activeItem ? (
    <View style={{ paddingTop: 8 }}>
      <AppButton
        label="Set budgets"
        onPress={() => router.navigate('/budgets')}
      />
    </View>
  ) : (
    <View style={{ gap: 6, paddingTop: 8 }}>
      <AppButton
        label={
          isCategory
            ? 'Adjust limit'
            : worstCategory
              ? `Inspect ${worstCategory.name}`
              : 'Adjust budgets'
        }
        hintLabel={
          isCategory
            ? `Adjust budget limit for ${activeItem.name}`
            : worstCategory
              ? `Inspect ${worstCategory.name} burn pace`
              : 'Adjust monthly budgets'
        }
        onPress={() => {
          if (isCategory) {
            editor('budgets', '', activeItem.id);
          } else if (worstCategory) {
            selectTarget(worstCategory.id);
          } else {
            router.navigate('/budgets');
          }
        }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isCategory ? 'Back to Monthly pace' : 'Open budgets'}
        onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          if (isCategory) selectTarget('overall');
          else router.navigate('/budgets');
        }}
        style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <Label small tone="secondary">
          {isCategory
            ? `Spent ${money(activeItem.spentPaise)} of ${money(activeItem.limitPaise)} · Back to Monthly`
            : `Spent ${money(activeItem.spentPaise)} of ${money(activeItem.limitPaise)}`}
        </Label>
      </Pressable>
    </View>
  );

  return (
    <BottomSheet title="Burn-rate pace" footer={footer}>
      {!overall || !activeItem ? (
        <View style={{ gap: 16, paddingVertical: 12 }}>
          <PaceEmptyChrono3D size={96} />
          <EmptyState
            title="No budgets to pace"
            message="Set category limits to track your monthly burn rate."
          />
        </View>
      ) : (
        <View style={{ gap: 14 }}>
          {targets.length > 1 && (
            <PaceTargetSwitcher
              items={targets}
              selectedId={activeItem.id}
              onSelect={selectTarget}
            />
          )}

          <PaceSectionTransition>
            <BurnRateStage3D
              item={activeItem}
              clock={clock}
              model={model}
              sim={sim}
              onFlipModel={handleFlipModel}
            />
          </PaceSectionTransition>

          {clock.kind === 'current' && (
            <PaceWhatIfKeycaps
              simDeltaPaise={simDeltaPaise}
              onAdjust={handleAdjustSim}
              onReset={handleResetSim}
            />
          )}
        </View>
      )}
    </BottomSheet>
  );
}
