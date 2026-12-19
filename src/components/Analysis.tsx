import { memo, startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Gyroscope } from 'expo-sensors';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {
  ANALYSIS_MODES,
  buildAnalysisSnapshot,
  type AnalysisMode,
  type AnalysisRow,
  type AnalysisSnapshot,
  type AnalysisTone,
} from '../services/analysis';
import { money, type Summary } from '../services/summary';
import { radius, type as typography, useColors } from '../theme/tokens';
import {
  AnalysisDonut3D,
  AnalysisEmptyLens3D,
  AnalysisFlowBars3D,
  AnalysisPrismHero3D,
  AnalysisSectionTransition,
  AnimatedBreakdownBar,
  LeakMedal3D,
  SLICE_PALETTE,
} from './AnalysisModels3D';
import { CashbackLinkEmblem3D } from './CashbackVault3D';
import { AppButton } from './kit';
import { WrappedDeckEmblem3D } from './MoneyWrapped3D';
import { HeatmapCubeEmblem3D } from './NoSpendHeatmap';
import { Amount, Label, Row } from './ui';

const CRISP_SPRING = { damping: 24, stiffness: 380, mass: 0.55 } as const;
const INITIAL_VISIBLE_ROWS = 4;

function toneColor(tone: AnalysisTone, c: ReturnType<typeof useColors>) {
  switch (tone) {
    case 'coral':
      return c.coral;
    case 'amber':
      return c.amber;
    case 'secondary':
      return c.secondary;
    case 'champagne':
    default:
      return c.champagne;
  }
}

/**
 * Borderless minimal mode switcher (Hick's Law: clean typography + hairline gold indicator).
 */
const MinimalModeStrip = memo(function MinimalModeStrip({
  mode,
  onSelect,
}: {
  mode: AnalysisMode;
  onSelect: (next: AnalysisMode) => void;
}) {
  const c = useColors();
  return (
    <ScrollView
      horizontal
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.modeStrip}
    >
      {ANALYSIS_MODES.map((item) => {
        const active = item === mode;
        return (
          <Pressable
            key={item}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (item === mode) return;
              void Haptics.selectionAsync().catch(() => {});
              onSelect(item);
            }}
            style={({ pressed }) => [styles.modeTab, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Text
              style={[
                typography.hint,
                {
                  color: active ? c.champagne : c.secondary,
                  fontWeight: active ? '700' : '500',
                },
              ]}
            >
              {item}
            </Text>
            <View
              style={[
                styles.modeUnderline,
                { backgroundColor: active ? c.champagne : 'transparent' },
              ]}
            />
          </Pressable>
        );
      })}
    </ScrollView>
  );
});

/**
 * Single Centered 3D Stage (Hick's Law):
 * One focal 3D model, one hero number, one plain-English takeaway.
 */
const AnalysisSingleStage3D = memo(function AnalysisSingleStage3D({
  s,
  snapshot,
  selectedId,
  onSelect,
  onToggleId,
  tiltX,
  tiltY,
  animate,
}: {
  s: Summary;
  snapshot: AnalysisSnapshot;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onToggleId: (id: string) => void;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
  animate: boolean;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const accent = toneColor(snapshot.tone, c);

  const pop = useSharedValue(1);
  const sheen = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      pop.value = 1;
      return;
    }
    pop.value = withSequence(
      withTiming(0.988, { duration: 40 }),
      withSpring(1, CRISP_SPRING),
    );
    sheen.value = 0;
    sheen.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) });
    return () => {
      cancelAnimation(pop);
      cancelAnimation(sheen);
    };
  }, [pop, reduced, sheen, snapshot.mode, s.period]);

  const stageStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateX: tiltX.value + 'deg' },
      { rotateY: tiltY.value + 'deg' },
      { scale: pop.value },
    ],
  }));

  const glintStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tiltY.value * 22 }],
  }));

  const sheenStyle = useAnimatedStyle(() => ({
    opacity: sheen.value > 0 && sheen.value < 1 ? 0.16 : 0,
    transform: [{ translateX: -140 + sheen.value * 440 }, { rotateZ: '20deg' }],
  }));

  const netSign = snapshot.netFlowPaise >= 0 ? '+' : '−';
  const netDisplay = `${netSign}${money(Math.abs(snapshot.netFlowPaise))}`;
  const hasData = snapshot.rows.length > 0;

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[
        styles.stage,
        { backgroundColor: c.metal, borderColor: hasData ? accent : c.edge },
        stageStyle,
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.glint, { backgroundColor: accent }, glintStyle]}
      />
      <Animated.View pointerEvents="none" style={[styles.sheen, sheenStyle]} />

      <View style={styles.stageTop}>
        <Text style={[typography.tab, { color: c.secondary, letterSpacing: 1.1 }]}>
          {snapshot.mode.toUpperCase()}
        </Text>
        <Text style={[typography.tab, { color: accent, letterSpacing: 0.6 }]}>
          {snapshot.badgeLabel}
        </Text>
      </View>

      {!hasData ? (
        <View style={styles.stageCenter}>
          <AnalysisEmptyLens3D size={92} animate={animate} />
          <Label heading>{'No data for ' + s.period}</Label>
          <Text style={[typography.hint, { color: c.secondary, textAlign: 'center' }]}>
            Log an entry or switch months.
          </Text>
          <AppButton label="Log entry" onPress={() => router.push('/quick-add')} />
        </View>
      ) : (
        <View style={styles.stageCenter}>
          {!snapshot.isFlow && !snapshot.isAccount && snapshot.totalPaise > 0 && (
            <AnalysisDonut3D
              rows={snapshot.rows}
              totalPaise={snapshot.totalPaise}
              selectedId={selectedId}
              onSelect={onSelect}
            />
          )}

          {snapshot.isFlow && (
            <AnalysisFlowBars3D
              rows={snapshot.rows}
              maxAbsPaise={snapshot.maxAbsPaise}
              selectedId={selectedId}
              isIncome={snapshot.isIncomeMode}
              onSelect={onToggleId}
            />
          )}

          {snapshot.isAccount && (
            <AnalysisPrismHero3D
              mode={snapshot.mode}
              tone={snapshot.tone}
              size={112}
              animate={animate}
            />
          )}

          {!snapshot.isAccount ? (
            <Amount hero align="center" value={snapshot.totalPaise} />
          ) : (
            <Text
              accessibilityLabel={`Net flow ${netDisplay}`}
              style={[
                typography.amount,
                typography.numeric,
                { color: c.ink, textAlign: 'center' },
              ]}
            >
              {netDisplay}
            </Text>
          )}

          <Text
            numberOfLines={2}
            style={[typography.hint, { color: c.secondary, textAlign: 'center' }]}
          >
            {snapshot.headline}
          </Text>

          {selectedId && (
            <Pressable
              accessibilityRole="button"
              onPress={() => onSelect(null)}
              style={styles.quietLink}
            >
              <Text style={[typography.tab, { color: c.champagne }]}>Show all</Text>
            </Pressable>
          )}
        </View>
      )}
    </Animated.View>
  );
});

const MinimalBreakdownRow = memo(function MinimalBreakdownRow({
  row,
  index,
  snapshot,
  selected,
  onToggle,
}: {
  row: AnalysisRow;
  index: number;
  snapshot: AnalysisSnapshot;
  selected: boolean;
  onToggle: (id: string) => void;
}) {
  const c = useColors();
  const sliceColor = SLICE_PALETTE[index % SLICE_PALETTE.length].fill;
  const barColor = snapshot.isAccount
    ? row.isPositive
      ? c.champagne
      : c.coral
    : snapshot.isFlow
      ? snapshot.isIncomeMode
        ? c.champagne
        : c.amber
      : sliceColor;

  const ratio =
    snapshot.isFlow || snapshot.isAccount
      ? row.absPaise / snapshot.maxAbsPaise
      : row.sharePct / 100;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onToggle(row.id);
      }}
      style={({ pressed }) => [
        styles.flatRow,
        {
          backgroundColor: selected || pressed ? c.metal : 'transparent',
          borderColor: selected ? c.champagne : 'transparent',
        },
      ]}
    >
      <Row>
        <View style={styles.rowLeft}>
          {!snapshot.isFlow && !snapshot.isAccount && (
            <View style={[styles.swatchDot, { backgroundColor: sliceColor }]} />
          )}
          <Label>{row.label}</Label>
        </View>
        <Amount value={row.amountPaise} />
      </Row>

      <AnimatedBreakdownBar ratio={ratio} color={barColor} delay={index * 18} />

      <Row>
        <Text
          style={[
            typography.tab,
            {
              color: snapshot.isAccount
                ? row.isPositive
                  ? c.champagne
                  : c.coral
                : row.overBudget
                  ? c.coral
                  : c.secondary,
            },
          ]}
        >
          {snapshot.isAccount
            ? row.isPositive
              ? 'Net inflow'
              : 'Net outflow'
            : snapshot.isFlow
              ? snapshot.peakRow?.id === row.id
                ? 'Peak day'
                : `${row.sharePct.toFixed(0)}%`
              : `${row.sharePct.toFixed(1)}%${row.overBudget ? ' · Over limit' : ''}`}
        </Text>
        {row.savedPaise > 0 && (
          <Label tone="champagne">{`−${money(row.savedPaise)} cashback`}</Label>
        )}
      </Row>
    </Pressable>
  );
});

export function Analysis({ s }: { s: Summary }) {
  const [mode, setMode] = useState<AnalysisMode>(ANALYSIS_MODES[0]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const c = useColors();
  const reduced = useReducedMotion();
  const isFocused = useIsFocused();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const isActive = isFocused && appActive;

  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);
  const smoothRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setAppActive(state === 'active');
    });
    return () => sub.remove();
  }, []);

  // Zero-allocation EMA-smoothed gyroscope tilt gated on focus, app state, and reduced motion.
  useEffect(() => {
    if (reduced || !isActive) {
      smoothRef.current = { x: 0, y: 0 };
      tiltX.value = withTiming(0, { duration: 140 });
      tiltY.value = withTiming(0, { duration: 140 });
      return;
    }
    let mounted = true;
    let subscription: { remove: () => void } | null = null;

    async function start() {
      try {
        if (!(await Gyroscope.isAvailableAsync()) || !mounted) return;
        Gyroscope.setUpdateInterval(80);
        subscription = Gyroscope.addListener(({ x, y }) => {
          if (!mounted) return;
          const targetX = Math.max(-4, Math.min(4, x * 2.2));
          const targetY = Math.max(-4, Math.min(4, y * 2.2));
          const prev = smoothRef.current;
          const nextX = prev.x + (targetX - prev.x) * 0.28;
          const nextY = prev.y + (targetY - prev.y) * 0.28;
          if (Math.abs(nextX - prev.x) < 0.08 && Math.abs(nextY - prev.y) < 0.08) return;
          smoothRef.current = { x: nextX, y: nextY };
          tiltX.value = nextX;
          tiltY.value = nextY;
        });
      } catch {
        // Sensor unavailable on emulator/test environments
      }
    }

    void start();
    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, [isActive, reduced, tiltX, tiltY]);

  const snapshot = useMemo(() => buildAnalysisSnapshot(s, mode), [s, mode]);

  const handleModeChange = useCallback((next: AnalysisMode) => {
    startTransition(() => {
      setMode(next);
      setSelectedId(null);
      setExpanded(false);
    });
  }, []);

  const handleToggleRow = useCallback((id: string) => {
    setSelectedId((prev) => (prev === id ? null : id));
  }, []);

  const visibleRows = useMemo(
    () => (expanded ? snapshot.rows : snapshot.rows.slice(0, INITIAL_VISIBLE_ROWS)),
    [expanded, snapshot.rows],
  );
  const hiddenCount = Math.max(0, snapshot.rows.length - visibleRows.length);
  const transitionKey = `${mode}:${s.period}`;

  return (
    <View style={{ gap: 20 }}>
      <MinimalModeStrip mode={mode} onSelect={handleModeChange} />

      <AnalysisSingleStage3D
        s={s}
        snapshot={snapshot}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onToggleId={handleToggleRow}
        tiltX={tiltX}
        tiltY={tiltY}
        animate={isActive}
      />

      {snapshot.isExpenseMode && s.cashback.totalLinkedPaise > 0 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/cashback-link')}
          style={[styles.slimRibbon, { borderColor: c.edge }]}
        >
          <View style={styles.rowLeft}>
            <CashbackLinkEmblem3D size={28} animate={isActive} />
            <Label tone="champagne">
              {`Net spend after ${money(s.cashback.totalLinkedPaise)} cashback`}
            </Label>
          </View>
          <Text style={[typography.tab, { color: c.champagne }]}>Manage →</Text>
        </Pressable>
      )}
      {snapshot.isExpenseMode &&
        s.cashback.totalLinkedPaise === 0 &&
        s.cashback.unlinkedCandidates.length > 0 && (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/cashback-link')}
            style={[styles.slimRibbon, { borderColor: c.edge }]}
          >
            <View style={styles.rowLeft}>
              <CashbackLinkEmblem3D size={28} animate={isActive} />
              <Label small>
                {`${s.cashback.unlinkedCandidates.length} wallet cashback ready to link`}
              </Label>
            </View>
            <Text style={[typography.tab, { color: c.champagne }]}>Link →</Text>
          </Pressable>
        )}

      {snapshot.rows.length > 0 && (
        <AnalysisSectionTransition transitionKey={transitionKey}>
          <View style={{ gap: 6 }}>
            {visibleRows.map((row, i) => (
              <MinimalBreakdownRow
                key={row.id}
                row={row}
                index={i}
                snapshot={snapshot}
                selected={selectedId === row.id}
                onToggle={handleToggleRow}
              />
            ))}
            {hiddenCount > 0 && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => {});
                  setExpanded(true);
                }}
                style={styles.expandTouch}
              >
                <Text style={[typography.hint, { color: c.champagne, fontWeight: '600' }]}>
                  {`Show ${hiddenCount} more`}
                </Text>
              </Pressable>
            )}
          </View>
        </AnalysisSectionTransition>
      )}

      {snapshot.isExpenseMode && snapshot.leaks.length > 0 && (
        <View style={[styles.sectionBlock, { borderTopColor: c.raised }]}>
          <Text style={[typography.tab, { color: c.secondary, letterSpacing: 1 }]}>
            TOP 3 SPENDING LEAKS
          </Text>
          <View style={{ gap: 10 }}>
            {snapshot.leaks.map((leak) => (
              <View key={leak.id} style={styles.leakRow}>
                <LeakMedal3D rank={leak.rank} size={30} />
                <View style={{ flex: 1 }}>
                  <Row>
                    <Label>
                      {leak.rank}. {leak.name}
                    </Label>
                    <Amount value={leak.amountPaise} />
                  </Row>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      <View style={[styles.sectionBlock, { borderTopColor: c.raised }]}>
        <Text style={[typography.tab, { color: c.secondary, letterSpacing: 1 }]}>
          EXPLORE
        </Text>

        <View style={styles.exploreRow}>
          <View style={styles.rowLeft}>
            <HeatmapCubeEmblem3D
              size={34}
              noSpendRatePct={s.heatmap.noSpendRatePct}
              animate={isActive && s.heatmap.elapsedDays > 0}
            />
            <View style={{ gap: 2, flex: 1 }}>
              <Label>No-spend heatmap</Label>
              <Label small>
                {s.heatmap.elapsedDays > 0
                  ? `${s.heatmap.noSpendCount} of ${s.heatmap.elapsedDays} days ₹0 · Best ${s.heatmap.bestNoSpendStreak}d`
                  : 'Month has not started'}
              </Label>
            </View>
          </View>
          <AppButton
            label="Open"
            hintLabel="Open monthly no-spend day heatmap"
            onPress={() => router.push('/no-spend-heatmap')}
          />
        </View>

        <View
          style={[
            styles.exploreRow,
            { borderTopWidth: 1, borderTopColor: c.raised, paddingTop: 12 },
          ]}
        >
          <View style={styles.rowLeft}>
            <WrappedDeckEmblem3D size={34} animate={isActive} />
            <View style={{ gap: 2, flex: 1 }}>
              <Label>Monthly Wrapped</Label>
              <Label small>
                {s.wrapped.topCategory
                  ? `Top: ${s.wrapped.topCategory.name} · ${s.wrapped.noSpendStreak.bestDays}d ₹0 streak`
                  : '4-card monthly recap'}
              </Label>
            </View>
          </View>
          <AppButton
            label="Open"
            hintLabel="Open Monthly Money Wrapped recap"
            onPress={() => router.push('/money-wrapped')}
          />
        </View>

        <View
          style={[
            styles.exploreRow,
            { borderTopWidth: 1, borderTopColor: c.raised, paddingTop: 12 },
          ]}
        >
          <View style={styles.rowLeft}>
            <View style={{ gap: 2, flex: 1 }}>
              <Label>Trends &amp; Net Worth</Label>
              <Label small>3M / 6M / 12M curve &amp; category drift</Label>
            </View>
          </View>
          <AppButton
            label="Open"
            hintLabel="Open multi-month trends and net worth"
            onPress={() => router.push('/trends')}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  modeStrip: {
    gap: 20,
    paddingHorizontal: 2,
  },
  modeTab: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  modeUnderline: {
    height: 2,
    width: '100%',
    borderRadius: 1,
  },
  stage: {
    borderRadius: radius.card + 6,
    paddingVertical: 20,
    paddingHorizontal: 18,
    gap: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  glint: {
    position: 'absolute',
    top: 0,
    left: '28%',
    width: '44%',
    height: 2,
    opacity: 0.7,
  },
  sheen: {
    position: 'absolute',
    top: -40,
    left: 0,
    width: 68,
    height: 320,
    backgroundColor: '#FFF1C7',
  },
  stageTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stageCenter: {
    alignItems: 'center',
    gap: 8,
  },
  quietLink: {
    minHeight: 48,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  slimRibbon: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  swatchDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  flatRow: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
    minHeight: 48,
    gap: 6,
  },
  expandTouch: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionBlock: {
    borderTopWidth: 1,
    paddingTop: 18,
    gap: 12,
  },
  leakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
  },
  exploreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: 52,
  },
});
