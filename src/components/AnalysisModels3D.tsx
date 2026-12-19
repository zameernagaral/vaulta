import { memo, type ReactNode, useEffect, useId, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
  G,
  Line,
} from 'react-native-svg';
import type { AnalysisMode, AnalysisRow, AnalysisTone } from '../services/analysis';
import { money } from '../services/summary';
import { type as typography, useColors } from '../theme/tokens';

const CRISP_SPRING = { damping: 24, stiffness: 380, mass: 0.55 } as const;

export const SLICE_PALETTE = [
  { fill: '#E8C574', bright: '#FFF1C7', deep: '#7A5B1C' }, // Brushed Champagne Gold
  { fill: '#FFC56A', bright: '#FFE4B5', deep: '#8B5712' }, // Warm Amber
  { fill: '#9EB0C7', bright: '#DCE5F0', deep: '#465466' }, // Machined Steel
  { fill: '#FF958C', bright: '#FFCCC7', deep: '#8A302A' }, // Soft Coral
  { fill: '#C9A86A', bright: '#EFE0BC', deep: '#614B22' }, // Brushed Bronze
] as const;

function toneColors(tone: AnalysisTone) {
  switch (tone) {
    case 'coral':
      return { primary: '#FF958C', bright: '#FFD0CC', deep: '#7E2B25' };
    case 'amber':
      return { primary: '#FFC56A', bright: '#FFE6BE', deep: '#875410' };
    case 'secondary':
      return { primary: '#9AA7B8', bright: '#D8E0EA', deep: '#3E4857' };
    case 'champagne':
    default:
      return { primary: '#E8C574', bright: '#FFF1C7', deep: '#78591B' };
  }
}

/**
 * Mode-specific 3D Brushed Gold sculptural hero model.
 * Uses a single GPU clock (`phase`) and hardware texture caching for locked 60/120fps.
 */
export const AnalysisPrismHero3D = memo(function AnalysisPrismHero3D({
  mode,
  tone,
  size = 104,
  animate = true,
}: {
  mode: AnalysisMode;
  tone: AnalysisTone;
  size?: number;
  animate?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const pal = toneColors(tone);

  const phase = useSharedValue(0);
  const pop = useSharedValue(1);

  const variant = mode.endsWith('Flow')
    ? 'flow'
    : mode === 'Account Analysis'
      ? 'accounts'
      : 'overview';

  useEffect(() => {
    if (reduced) {
      pop.value = 1;
      return;
    }
    pop.value = withSequence(
      withTiming(0.92, { duration: 45, easing: Easing.out(Easing.quad) }),
      withSpring(1, CRISP_SPRING),
    );
  }, [pop, reduced, variant]);

  useEffect(() => {
    if (reduced || !animate) {
      cancelAnimation(phase);
      phase.value = 0;
      return;
    }
    phase.value = withRepeat(
      withTiming(Math.PI * 2, { duration: 4600, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(phase);
  }, [animate, phase, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 680 },
      { translateY: Math.sin(phase.value) * -2.8 },
      { rotateY: Math.cos(phase.value) * 6 + 'deg' },
      { rotateX: '6deg' },
      { scale: pop.value },
    ],
  }));

  const goldId = `anGold_${uid}`;
  const darkId = `anDark_${uid}`;
  const accentId = `anAcc_${uid}`;
  const glowId = `anGlow_${uid}`;

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[{ width: size, height: size }, animStyle]}
      accessible={false}
    >
      <Svg width={size} height={size} viewBox="0 0 112 112">
        <Defs>
          <LinearGradient id={goldId} x1="10%" y1="0%" x2="90%" y2="100%">
            <Stop offset="0%" stopColor="#FFF1C7" />
            <Stop offset="48%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#654B16" />
          </LinearGradient>
          <LinearGradient id={darkId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#2D3648" />
            <Stop offset="100%" stopColor="#0E131D" />
          </LinearGradient>
          <LinearGradient id={accentId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={pal.bright} />
            <Stop offset="55%" stopColor={pal.primary} />
            <Stop offset="100%" stopColor={pal.deep} />
          </LinearGradient>
          <RadialGradient id={glowId} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={pal.primary} stopOpacity={0.3} />
            <Stop offset="100%" stopColor={pal.primary} stopOpacity={0} />
          </RadialGradient>
        </Defs>

        <Ellipse cx={56} cy={95} rx={36} ry={9} fill={pal.deep} opacity={0.28} />
        <Ellipse
          cx={56}
          cy={92}
          rx={31}
          ry={7.5}
          fill={`url(#${darkId})`}
          stroke="#E8C574"
          strokeOpacity={0.35}
          strokeWidth={1}
        />
        <Circle cx={56} cy={52} r={38} fill={`url(#${glowId})`} />

        {variant === 'overview' && (
          <G>
            <Ellipse cx={56} cy={62} rx={31} ry={17} fill={`url(#${darkId})`} />
            <Path
              d="M 25 53 L 25 62 A 31 17 0 0 0 87 62 L 87 53 Z"
              fill={`url(#${darkId})`}
              stroke="#4A566B"
              strokeWidth={0.8}
            />
            <Ellipse
              cx={56}
              cy={53}
              rx={31}
              ry={17}
              fill={`url(#${darkId})`}
              stroke="#E8C574"
              strokeOpacity={0.45}
              strokeWidth={1}
            />
            <Path d="M 56 47 L 85 39 L 85 48 A 31 17 0 0 1 56 64 Z" fill={pal.deep} />
            <Path
              d="M 56 47 L 56 26 A 31 17 0 0 1 86 43 L 56 47 Z"
              fill={`url(#${accentId})`}
              stroke="#FFF1C7"
              strokeWidth={0.9}
            />
            <Path d="M 56 53 L 31 44 A 31 17 0 0 1 56 36 Z" fill="#9EB0C7" opacity={0.75} />
            <Ellipse cx={56} cy={51} rx={9} ry={5} fill={`url(#${goldId})`} />
            <Ellipse cx={56} cy={50} rx={4.5} ry={2.4} fill="#141923" />
          </G>
        )}

        {variant === 'flow' && (
          <G>
            <Polygon points="24,62 34,56 44,62 34,68" fill="#D2DCE8" />
            <Polygon points="24,62 34,68 34,86 24,80" fill="#6F8096" />
            <Polygon points="34,68 44,62 44,80 34,86" fill="#3B4657" />

            <Polygon points="46,34 56,28 66,34 56,40" fill="#FFF1C7" />
            <Polygon points="46,34 56,40 56,86 46,80" fill={`url(#${accentId})`} />
            <Polygon points="56,40 66,34 66,80 56,86" fill={pal.deep} />

            <Polygon points="68,48 78,42 88,48 78,54" fill="#FFE6BE" />
            <Polygon points="68,48 78,54 78,86 68,80" fill={`url(#${goldId})`} />
            <Polygon points="78,54 88,48 88,80 78,86" fill="#5A4315" />

            <Path
              d="M 28 50 Q 54 16 84 36"
              fill="none"
              stroke="#FFF1C7"
              strokeWidth={1.8}
              strokeDasharray="3 3"
              opacity={0.85}
            />
            <Circle cx={56} cy={22} r={3.5} fill="#FFF1C7" />
          </G>
        )}

        {variant === 'accounts' && (
          <G>
            <Rect x={53} y={32} width={6} height={54} rx={3} fill={`url(#${goldId})`} />
            <Polygon points="24,39 88,35 88,40 24,44" fill={`url(#${accentId})`} />
            <Circle
              cx={56}
              cy={38}
              r={6}
              fill={`url(#${goldId})`}
              stroke="#141923"
              strokeWidth={1.5}
            />

            <Line x1={29} y1={43} x2={22} y2={62} stroke="#E8C574" strokeWidth={1.2} />
            <Line x1={29} y1={43} x2={36} y2={62} stroke="#E8C574" strokeWidth={1.2} />
            <Ellipse
              cx={29}
              cy={65}
              rx={13}
              ry={5}
              fill={`url(#${darkId})`}
              stroke="#E8C574"
              strokeWidth={1}
            />
            <Circle cx={29} cy={59} r={5.5} fill={`url(#${goldId})`} />

            <Line x1={83} y1={39} x2={76} y2={58} stroke="#E8C574" strokeWidth={1.2} />
            <Line x1={83} y1={39} x2={90} y2={58} stroke="#E8C574" strokeWidth={1.2} />
            <Ellipse
              cx={83}
              cy={61}
              rx={13}
              ry={5}
              fill={`url(#${darkId})`}
              stroke={pal.primary}
              strokeWidth={1}
            />
            <Circle cx={80} cy={55} r={5} fill={`url(#${accentId})`} />
            <Circle cx={86} cy={53} r={5} fill={`url(#${goldId})`} />
          </G>
        )}
      </Svg>
    </Animated.View>
  );
});

/**
 * Interactive 3D Extruded Metallic Donut Chart.
 * Memoizes arc math and uses a single specular rim + GPU texture caching for crisp 60/120fps.
 */
export const AnalysisDonut3D = memo(function AnalysisDonut3D({
  rows,
  totalPaise,
  selectedId,
  onSelect,
}: {
  rows: AnalysisRow[];
  totalPaise: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const scale = useSharedValue(reduced ? 1 : 0.92);

  useEffect(() => {
    if (reduced) {
      scale.value = 1;
      return;
    }
    scale.value = 0.93;
    scale.value = withSpring(1, CRISP_SPRING);
  }, [reduced, rows.length, scale, totalPaise]);

  useEffect(() => {
    if (reduced) return;
    scale.value = withSequence(
      withTiming(0.97, { duration: 40 }),
      withSpring(1, CRISP_SPRING),
    );
  }, [reduced, scale, selectedId]);

  const containerStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 720 }, { rotateX: '10deg' }, { scale: scale.value }],
  }));

  const radius = 64;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    let offset = 0;
    return rows.map((row, idx) => {
      const arc = totalPaise > 0 ? (circumference * row.absPaise) / totalPaise : 0;
      const start = offset;
      offset += arc;
      return {
        row,
        arc: Math.max(0, arc - 3.5),
        start,
        pal: SLICE_PALETTE[idx % SLICE_PALETTE.length],
      };
    });
  }, [circumference, rows, totalPaise]);

  const selectedRow = useMemo(
    () => rows.find((r) => r.id === selectedId) ?? null,
    [rows, selectedId],
  );

  const handleCycle = () => {
    if (!rows.length) return;
    void Haptics.selectionAsync().catch(() => { });
    if (!selectedId) {
      onSelect(rows[0].id);
      return;
    }
    const idx = rows.findIndex((r) => r.id === selectedId);
    if (idx === -1 || idx === rows.length - 1) {
      onSelect(null);
    } else {
      onSelect(rows[idx + 1].id);
    }
  };

  const coreId = `donutCore_${uid}`;

  return (
    <View style={styles.donutWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          selectedRow
            ? `${selectedRow.label} ${selectedRow.sharePct.toFixed(1)}%. Tap to inspect next category.`
            : 'Interactive 3D breakdown ring. Tap to inspect categories.'
        }
        onPress={handleCycle}
        style={styles.donutTouch}
      >
        <Animated.View
          renderToHardwareTextureAndroid
          style={[styles.donutStage, containerStyle]}
        >
          <Svg width={184} height={192} viewBox="0 0 184 192">
            <Defs>
              <RadialGradient id={coreId} cx="42%" cy="35%" r="65%">
                <Stop offset="0%" stopColor="#262F3F" />
                <Stop offset="100%" stopColor="#0C1018" />
              </RadialGradient>
            </Defs>

            <Ellipse cx={92} cy={176} rx={58} ry={10} fill="#000000" opacity={0.32} />

            {/* 3D Extruded Bottom Rim */}
            {segments.map(({ row, arc, start, pal }) => (
              <Circle
                key={`${row.id}-depth`}
                cx={92}
                cy={99}
                r={radius}
                stroke={pal.deep}
                fill="none"
                strokeWidth={selectedId === row.id ? 26 : 22}
                transform="rotate(-90 92 99)"
                strokeDasharray={[arc, circumference]}
                strokeDashoffset={-start}
                opacity={selectedId && selectedId !== row.id ? 0.3 : 0.95}
              />
            ))}

            {/* Top Metallic Segments */}
            {segments.map(({ row, arc, start, pal }) => (
              <Circle
                key={row.id}
                cx={92}
                cy={92}
                r={radius}
                stroke={pal.fill}
                fill="none"
                strokeWidth={selectedId === row.id ? 26 : 22}
                transform="rotate(-90 92 92)"
                strokeDasharray={[arc, circumference]}
                strokeDashoffset={-start}
                opacity={selectedId && selectedId !== row.id ? 0.35 : 1}
              />
            ))}

            {/* Single machined specular outer rim */}
            <Circle
              cx={92}
              cy={92}
              r={radius + 10}
              stroke="#FFF1C7"
              strokeOpacity={0.28}
              strokeWidth={1.5}
              fill="none"
            />

            {/* Center Obsidian Vault Core */}
            <Circle
              cx={92}
              cy={92}
              r={46}
              fill={`url(#${coreId})`}
              stroke="#E8C574"
              strokeOpacity={0.3}
              strokeWidth={1.2}
            />
          </Svg>

          <View pointerEvents="none" style={styles.donutCenter}>
            {selectedRow ? (
              <>
                <Text
                  numberOfLines={1}
                  style={[typography.tab, { color: c.champagne, textAlign: 'center' }]}
                >
                  {selectedRow.sharePct.toFixed(1)}%
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    typography.hint,
                    { color: c.ink, fontWeight: '700', textAlign: 'center', maxWidth: 82 },
                  ]}
                >
                  {selectedRow.label}
                </Text>
              </>
            ) : (
              <>
                <Text style={[typography.tab, { color: c.secondary, textAlign: 'center' }]}>
                  {rows.length} {rows.length === 1 ? 'ITEM' : 'ITEMS'}
                </Text>
                <Text style={[typography.hint, { color: c.champagne, fontWeight: '700' }]}>
                  Tap slice
                </Text>
              </>
            )}
          </View>
        </Animated.View>
      </Pressable>
    </View>
  );
});

const PillarBar3D = memo(function PillarBar3D({
  row,
  maxAbsPaise,
  index,
  selected,
  isIncome,
  onSelect,
}: {
  row: AnalysisRow;
  maxAbsPaise: number;
  index: number;
  selected: boolean;
  isIncome: boolean;
  onSelect: (id: string) => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const targetHeight = Math.max(14, Math.round((row.absPaise / maxAbsPaise) * 92));
  const scaleY = useSharedValue(reduced ? 1 : 0.12);

  useEffect(() => {
    if (reduced) {
      scaleY.value = 1;
      return;
    }
    scaleY.value = 0.12;
    scaleY.value = withDelay(Math.min(index * 22, 160), withSpring(1, CRISP_SPRING));
  }, [index, reduced, row.absPaise, scaleY]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: scaleY.value }],
  }));

  const pal = selected
    ? { fill: '#E8C574', bright: '#FFF1C7', deep: '#7A5B1C' }
    : isIncome
      ? { fill: '#C9A86A', bright: '#F2E3BE', deep: '#5E491E' }
      : { fill: '#9EB0C7', bright: '#DCE5F0', deep: '#465466' };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${row.label}: ${money(row.amountPaise)}`}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => { });
        onSelect(row.id);
      }}
      style={styles.pillarTouch}
    >
      <View style={styles.pillarTrack}>
        <Animated.View
          renderToHardwareTextureAndroid
          style={[styles.pillarOrigin, animStyle]}
        >
          <Svg width={36} height={targetHeight + 14} viewBox={`0 0 36 ${targetHeight + 14}`}>
            <Polygon points="6,8 18,2 30,8 18,14" fill={pal.bright} />
            <Polygon
              points={`6,8 18,14 18,${targetHeight + 12} 6,${targetHeight + 6}`}
              fill={pal.fill}
            />
            <Polygon
              points={`18,14 30,8 30,${targetHeight + 6} 18,${targetHeight + 12}`}
              fill={pal.deep}
            />
          </Svg>
        </Animated.View>
      </View>
      <Text
        style={[
          typography.tab,
          { color: selected ? c.champagne : c.secondary, marginTop: 4 },
        ]}
      >
        {row.shortLabel}
      </Text>
    </Pressable>
  );
});

/**
 * Interactive 3D Isometric Column Chart for Expense Flow & Income Flow.
 */
export const AnalysisFlowBars3D = memo(function AnalysisFlowBars3D({
  rows,
  maxAbsPaise,
  selectedId,
  isIncome,
  onSelect,
}: {
  rows: AnalysisRow[];
  maxAbsPaise: number;
  selectedId: string | null;
  isIncome: boolean;
  onSelect: (id: string) => void;
}) {
  const c = useColors();
  const active = useMemo(
    () => rows.find((r) => r.id === selectedId) ?? rows[rows.length - 1] ?? null,
    [rows, selectedId],
  );

  return (
    <View style={{ gap: 6, alignItems: 'center', width: '100%' }}>
      {active && (
        <View style={styles.flowCallout}>
          <Text style={[typography.tab, { color: c.secondary }]}>{active.label}</Text>
          <Text
            style={[
              typography.hint,
              typography.numeric,
              { color: c.champagne, fontWeight: '700' },
            ]}
          >
            {money(active.amountPaise)}
          </Text>
        </View>
      )}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.flowScroll}
      >
        {rows.map((row, idx) => (
          <PillarBar3D
            key={row.id}
            row={row}
            maxAbsPaise={maxAbsPaise}
            index={idx}
            selected={active?.id === row.id}
            isIncome={isIncome}
            onSelect={onSelect}
          />
        ))}
      </ScrollView>
    </View>
  );
});

/**
 * Floating 3D Brushed Gold Prism Lens for empty analysis states.
 */
export const AnalysisEmptyLens3D = memo(function AnalysisEmptyLens3D({
  size = 92,
  animate = true,
}: {
  size?: number;
  animate?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);

  useEffect(() => {
    if (reduced || !animate) {
      cancelAnimation(phase);
      phase.value = 0;
      return;
    }
    phase.value = withRepeat(
      withTiming(Math.PI * 2, { duration: 4000, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(phase);
  }, [animate, phase, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.sin(phase.value) * -2.6 }],
  }));

  const ringId = `emptyRing_${uid}`;
  const glassId = `emptyGlass_${uid}`;

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[{ width: size, height: size }, animStyle]}
      accessible={false}
    >
      <Svg width={size} height={size} viewBox="0 0 96 96">
        <Defs>
          <LinearGradient id={ringId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFF1C7" />
            <Stop offset="50%" stopColor="#E8C574" />
            <Stop offset="100%" stopColor="#654B16" />
          </LinearGradient>
          <RadialGradient id={glassId} cx="38%" cy="35%" r="65%">
            <Stop offset="0%" stopColor="#3B475C" stopOpacity={0.9} />
            <Stop offset="100%" stopColor="#121722" stopOpacity={0.95} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={48} cy={84} rx={24} ry={5} fill="#000000" opacity={0.28} />
        <Path
          d="M 62 60 L 79 77"
          stroke={`url(#${ringId})`}
          strokeWidth={8}
          strokeLinecap="round"
        />
        <Circle
          cx={44}
          cy={43}
          r={24}
          fill={`url(#${glassId})`}
          stroke={`url(#${ringId})`}
          strokeWidth={5}
        />
        <Path
          d="M 32 32 A 16 16 0 0 1 48 25"
          stroke="#FFF1C7"
          strokeWidth={2.2}
          strokeLinecap="round"
          fill="none"
          opacity={0.75}
        />
        <SvgText x={44} y={49} textAnchor="middle" fill="#E8C574" fontSize="18" fontWeight="700">
          ₹
        </SvgText>
      </Svg>
    </Animated.View>
  );
});

/**
 * Mini 3D Gold / Silver / Bronze hexagonal medallion for Top 3 Spending Leaks.
 */
export const LeakMedal3D = memo(function LeakMedal3D({
  rank,
  size = 30,
}: {
  rank: number;
  size?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `medal_${rank}_${uid}`;
  const colors =
    rank === 1
      ? ['#FFF1C7', '#E8C574', '#7A5B1C']
      : rank === 2
        ? ['#EFF4FA', '#B4C1D1', '#4E5B6E']
        : ['#FFE0C4', '#D29B6B', '#6B4423'];

  return (
    <Svg width={size} height={size} viewBox="0 0 36 36" accessible={false}>
      <Defs>
        <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor={colors[0]} />
          <Stop offset="50%" stopColor={colors[1]} />
          <Stop offset="100%" stopColor={colors[2]} />
        </LinearGradient>
      </Defs>
      <Polygon points="18,4 31,11.5 31,26.5 18,34 5,26.5 5,11.5" fill={colors[2]} />
      <Polygon
        points="18,2 31,9.5 31,24.5 18,32 5,24.5 5,9.5"
        fill={`url(#${gradId})`}
        stroke={colors[0]}
        strokeWidth={1}
      />
      <SvgText x={18} y={21} textAnchor="middle" fill="#141923" fontSize="13" fontWeight="800">
        {rank}
      </SvgText>
    </Svg>
  );
});

/**
 * GPU-animated hairline metallic bar using fast cubic easing (zero spring overhead).
 */
export const AnimatedBreakdownBar = memo(function AnimatedBreakdownBar({
  ratio,
  color,
  delay = 0,
}: {
  ratio: number;
  color: string;
  delay?: number;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const clamped = Math.max(0.03, Math.min(1, ratio));
  const widthPct = useSharedValue(reduced ? clamped : 0);

  useEffect(() => {
    if (reduced) {
      widthPct.value = clamped;
      return;
    }
    widthPct.value = withDelay(
      Math.min(delay, 90),
      withTiming(clamped, { duration: 180, easing: Easing.out(Easing.cubic) }),
    );
  }, [clamped, delay, reduced, widthPct]);

  const fillStyle = useAnimatedStyle(() => ({
    width: (widthPct.value * 100 + '%') as `${number}%`,
  }));

  return (
    <View style={[styles.barTrack, { backgroundColor: c.raised }]}>
      <Animated.View style={[styles.barFill, { backgroundColor: color }, fillStyle]} />
    </View>
  );
});

/**
 * Crisp 150ms fade + 6px rise transition when switching Analysis modes.
 */
export const AnalysisSectionTransition = memo(function AnalysisSectionTransition({
  transitionKey,
  delay = 0,
  children,
}: {
  transitionKey: string;
  delay?: number;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withDelay(
      delay,
      withTiming(1, { duration: 150, easing: Easing.out(Easing.quad) }),
    );
  }, [delay, progress, reduced, transitionKey]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 6 }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
});

const styles = StyleSheet.create({
  donutWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  donutTouch: {
    minWidth: 184,
    minHeight: 192,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutStage: {
    width: 184,
    height: 192,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenter: {
    position: 'absolute',
    top: 46,
    width: 92,
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  flowCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 2,
  },
  flowScroll: {
    alignItems: 'flex-end',
    gap: 6,
    paddingHorizontal: 4,
    paddingTop: 8,
    paddingBottom: 4,
  },
  pillarTouch: {
    minWidth: 48,
    minHeight: 128,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  pillarTrack: {
    height: 108,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  pillarOrigin: {
    transformOrigin: 'bottom',
  },
  barTrack: {
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 2,
  },
});
