import { memo, type PropsWithChildren, useEffect, useId, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Gyroscope } from 'expo-sensors';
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
  type SharedValue,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import {
  clampCapsuleTilt,
  clampLiquidTilt,
  getJarThemePalette,
  type LiquidJarItem,
} from '../services/liquidJars';
import { money, paise } from '../services/summary';
import { palettes, radius, space, type as typeTokens, useColors } from '../theme/tokens';
import { AppButton, AppInput } from './kit';
import { Amount, Label, Problem } from './ui';

export function useLiquidGyroTilt(enabled = true) {
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const liquidTiltDeg = useSharedValue(0);
  const capsuleX = useSharedValue(0);
  const capsuleY = useSharedValue(0);
  const [sensorActive, setSensorActive] = useState(false);

  useEffect(() => {
    if (!enabled || !focused || reduced) {
      liquidTiltDeg.value = 0;
      capsuleX.value = 0;
      capsuleY.value = 0;
      setSensorActive(false);
      return;
    }

    let live = true;
    let sub: ReturnType<typeof Gyroscope.addListener> | undefined;

    const stop = () => {
      sub?.remove();
      sub = undefined;
      liquidTiltDeg.value = 0;
      capsuleX.value = 0;
      capsuleY.value = 0;
      if (live) setSensorActive(false);
    };

    async function start() {
      try {
        if (
          !(await Gyroscope.isAvailableAsync()) ||
          !live ||
          sub ||
          AppState.currentState !== 'active'
        ) {
          return;
        }
        Gyroscope.setUpdateInterval(64);
        sub = Gyroscope.addListener((event) => {
          if (Math.abs(event.x) < 0.04 && Math.abs(event.y) < 0.04) return;
          liquidTiltDeg.value = withSpring(clampLiquidTilt(event.y), {
            damping: 14,
            stiffness: 120,
          });
          capsuleX.value = withSpring(clampCapsuleTilt(event.x), {
            overshootClamping: true,
          });
          capsuleY.value = withSpring(clampCapsuleTilt(event.y), {
            overshootClamping: true,
          });
        });
        if (live) setSensorActive(true);
      } catch {
        stop();
      }
    }

    void start();
    const appListener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void start();
      else stop();
    });

    return () => {
      live = false;
      appListener.remove();
      sub?.remove();
      sub = undefined;
      cancelAnimation(liquidTiltDeg);
      cancelAnimation(capsuleX);
      cancelAnimation(capsuleY);
      liquidTiltDeg.value = 0;
      capsuleX.value = 0;
      capsuleY.value = 0;
    };
  }, [capsuleX, capsuleY, enabled, focused, liquidTiltDeg, reduced]);

  return { liquidTiltDeg, capsuleX, capsuleY, sensorActive, reduced };
}

const CAPSULE_SIZES = {
  compact: { width: 54, height: 88, capHeight: 10, chamberRadius: 18 },
  card: { width: 76, height: 124, capHeight: 12, chamberRadius: 24 },
  hero: { width: 92, height: 148, capHeight: 14, chamberRadius: 28 },
  stage: { width: 116, height: 184, capHeight: 15, chamberRadius: 34 },
} as const;

export type CapsuleSize = keyof typeof CAPSULE_SIZES;

type CapsuleProps = {
  item: Pick<LiquidJarItem, 'id' | 'title' | 'fillRatio' | 'percent' | 'theme' | 'status'>;
  liquidTiltDeg?: SharedValue<number>;
  capsuleX?: SharedValue<number>;
  capsuleY?: SharedValue<number>;
  size?: CapsuleSize;
};

export const LiquidJarCapsule3D = memo(function LiquidJarCapsule3D({
  item,
  liquidTiltDeg,
  capsuleX,
  capsuleY,
  size = 'card',
}: CapsuleProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const isDark = c === palettes.dark;
  const reduced = useReducedMotion();
  const palette = getJarThemePalette(item.theme);
  const liquidColors = isDark ? palette.dark : palette.light;
  const dims = CAPSULE_SIZES[size];
  const chamberHeight = dims.height - dims.capHeight * 2;
  const chamberWidth = dims.width - 8;

  const targetFill = Math.max(0, Math.min(1, item.fillRatio));
  const fillProgress = useSharedValue(reduced ? targetFill : 0);
  const capsulePulse = useSharedValue(1);
  const flashOpacity = useSharedValue(0);
  const bubble1 = useSharedValue(0);
  const bubble2 = useSharedValue(0);
  const bubble3 = useSharedValue(0);
  const prevFill = useRef(targetFill);

  useEffect(() => {
    if (reduced) {
      fillProgress.value = targetFill;
      capsulePulse.value = 1;
      flashOpacity.value = 0;
      prevFill.current = targetFill;
      return;
    }
    fillProgress.value = withSpring(targetFill, { damping: 15, stiffness: 120 });
    if (targetFill > prevFill.current + 0.001) {
      capsulePulse.value = withSequence(
        withTiming(0.96, { duration: 75 }),
        withSpring(1.04, { damping: 10, stiffness: 260 }),
        withSpring(1, { damping: 14, stiffness: 220 }),
      );
      flashOpacity.value = withSequence(
        withTiming(0.7, { duration: 110 }),
        withTiming(0, { duration: 360, easing: Easing.out(Easing.quad) }),
      );
    }
    prevFill.current = targetFill;
    return () => {
      cancelAnimation(fillProgress);
      cancelAnimation(capsulePulse);
      cancelAnimation(flashOpacity);
    };
  }, [capsulePulse, fillProgress, flashOpacity, reduced, targetFill]);

  useEffect(() => {
    if (reduced || targetFill < 0.12) {
      cancelAnimation(bubble1);
      cancelAnimation(bubble2);
      cancelAnimation(bubble3);
      bubble1.value = 0;
      bubble2.value = 0;
      bubble3.value = 0;
      return;
    }
    bubble1.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 0 }),
      ),
      -1,
      false,
    );
    bubble2.value = withDelay(
      650,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 0 }),
        ),
        -1,
        false,
      ),
    );
    bubble3.value = withDelay(
      1200,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 0 }),
        ),
        -1,
        false,
      ),
    );
    return () => {
      cancelAnimation(bubble1);
      cancelAnimation(bubble2);
      cancelAnimation(bubble3);
    };
  }, [bubble1, bubble2, bubble3, reduced, targetFill]);

  const outerTiltStyle = useAnimatedStyle(() => {
    if (reduced) return {};
    const rx = capsuleX ? capsuleX.value : 0;
    const ry = capsuleY ? capsuleY.value : 0;
    return {
      transform: [
        { perspective: 800 },
        { rotateX: `${rx}deg` },
        { rotateY: `${ry}deg` },
        { scale: capsulePulse.value },
      ],
    };
  });

  const liquidStyle = useAnimatedStyle(() => {
    const ratio = fillProgress.value;
    const tilt = reduced ? 0 : (liquidTiltDeg ? liquidTiltDeg.value : 0);
    // Keep extra bottom margin so a +/-14deg tilt never exposes bottom glass corners
    const baseOverflow = 28;
    const height = ratio <= 0.002 ? 0 : Math.max(6, ratio * chamberHeight) + baseOverflow;
    return {
      height,
      opacity: ratio <= 0.002 ? 0 : 1,
      transform: [{ rotateZ: `${tilt}deg` }],
    };
  });

  const meniscusFlashStyle = useAnimatedStyle(() => ({
    opacity: flashOpacity.value,
  }));

  const travel = Math.max(18, chamberHeight * 0.45);
  const bubble1Style = useAnimatedStyle(() => ({
    opacity: bubble1.value > 0.05 && bubble1.value < 0.92 ? 0.55 : 0,
    transform: [{ translateY: -bubble1.value * travel }],
  }));
  const bubble2Style = useAnimatedStyle(() => ({
    opacity: bubble2.value > 0.05 && bubble2.value < 0.92 ? 0.45 : 0,
    transform: [{ translateY: -bubble2.value * travel * 0.85 }],
  }));
  const bubble3Style = useAnimatedStyle(() => ({
    opacity: bubble3.value > 0.05 && bubble3.value < 0.92 ? 0.5 : 0,
    transform: [{ translateY: -bubble3.value * travel * 0.72 }],
  }));

  const isFunded = item.status === 'funded';
  const borderColor = isFunded ? c.champagne : c.edge;
  const sheenId = `jarSheen_${uid}`;
  const rimId = `jarRim_${uid}`;
  const crownGradId = `jarCrown_${uid}`;
  const baseGradId = `jarBase_${uid}`;

  const capWidth = Math.round(dims.width * 0.66);
  const baseWidth = Math.round(dims.width * 0.78);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${item.title}, ${item.percent}% saved`}
      accessibilityValue={{ min: 0, max: 100, now: Math.min(100, item.percent) }}
      style={{
        width: dims.width,
        height: dims.height,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Animated.View
        style={[
          {
            width: dims.width,
            height: dims.height,
            alignItems: 'center',
            justifyContent: 'space-between',
          },
          outerTiltStyle,
        ]}
      >
        {/* 3D Extruded Brushed-Metal Crown Cap */}
        <Svg width={capWidth} height={dims.capHeight} viewBox={`0 0 ${capWidth} ${dims.capHeight}`}>
          <Defs>
            <LinearGradient id={crownGradId} x1="0" y1="0" x2="1" y2="1">
              <Stop
                offset="0"
                stopColor={isFunded ? c.champagne : c.ink}
                stopOpacity={isFunded ? '0.95' : '0.35'}
              />
              <Stop offset="0.5" stopColor={c.raised} stopOpacity="1" />
              <Stop offset="1" stopColor={c.metal} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Path
            d={`M 4 1 H ${capWidth - 4} L ${capWidth - 1} ${dims.capHeight - 1} H 1 Z`}
            fill={`url(#${crownGradId})`}
            stroke={borderColor}
            strokeWidth={1}
          />
          <Line
            x1={6}
            y1={2.5}
            x2={capWidth - 6}
            y2={2.5}
            stroke={isFunded ? c.champagne : c.ink}
            strokeOpacity={0.75}
            strokeWidth={1.2}
          />
          <Rect
            x={capWidth * 0.36}
            y={dims.capHeight * 0.48}
            width={capWidth * 0.28}
            height={2}
            rx={1}
            fill={isFunded ? c.champagne : c.edge}
          />
        </Svg>

        {/* Glass chamber */}
        <View
          style={{
            width: chamberWidth,
            height: chamberHeight,
            borderRadius: dims.chamberRadius,
            borderWidth: 1.5,
            borderColor,
            backgroundColor: isDark ? '#0F141D' : '#F3EFE5',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          {/* Tilting liquid column */}
          <Animated.View
            style={[
              {
                position: 'absolute',
                left: -chamberWidth * 0.25,
                bottom: -28,
                width: chamberWidth * 1.5,
                backgroundColor: liquidColors.body,
                overflow: 'hidden',
              },
              liquidStyle,
            ]}
          >
            {/* Glowing meniscus rim */}
            <View
              style={{
                height: 4,
                width: '100%',
                backgroundColor: liquidColors.meniscus,
              }}
            />
            {/* Pour shimmer flash */}
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: 12,
                  backgroundColor: '#FFFFFF',
                },
                meniscusFlashStyle,
              ]}
            />
            {/* Top specular liquid band */}
            <View
              style={{
                height: 10,
                width: '100%',
                backgroundColor: liquidColors.highlight,
                opacity: 0.55,
              }}
            />
            {/* Ambient rising micro-bubbles */}
            {!reduced && targetFill >= 0.12 && (
              <>
                <Animated.View
                  pointerEvents="none"
                  style={[
                    {
                      position: 'absolute',
                      left: '34%',
                      bottom: 32,
                      width: 5,
                      height: 5,
                      borderRadius: 2.5,
                      backgroundColor: liquidColors.meniscus,
                    },
                    bubble1Style,
                  ]}
                />
                <Animated.View
                  pointerEvents="none"
                  style={[
                    {
                      position: 'absolute',
                      left: '56%',
                      bottom: 30,
                      width: 4,
                      height: 4,
                      borderRadius: 2,
                      backgroundColor: liquidColors.meniscus,
                    },
                    bubble2Style,
                  ]}
                />
                <Animated.View
                  pointerEvents="none"
                  style={[
                    {
                      position: 'absolute',
                      left: '45%',
                      bottom: 34,
                      width: 3,
                      height: 3,
                      borderRadius: 1.5,
                      backgroundColor: '#FFFFFF',
                    },
                    bubble3Style,
                  ]}
                />
              </>
            )}
            {/* Deeper base shadow */}
            <View
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                height: '38%',
                backgroundColor: liquidColors.deep,
                opacity: 0.48,
              }}
            />
          </Animated.View>

          {/* Front glass specular sheen and etched measurement ticks */}
          <Svg
            pointerEvents="none"
            width={chamberWidth}
            height={chamberHeight}
            viewBox={`0 0 ${chamberWidth} ${chamberHeight}`}
            style={StyleSheet.absoluteFill}
          >
            <Defs>
              <LinearGradient id={sheenId} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity={isDark ? '0.28' : '0.45'} />
                <Stop offset="0.35" stopColor="#FFFFFF" stopOpacity="0.06" />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
              </LinearGradient>
              <LinearGradient id={rimId} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity={isDark ? '0.18' : '0.28'} />
              </LinearGradient>
            </Defs>
            <Rect
              x={4}
              y={6}
              width={Math.max(8, chamberWidth * 0.24)}
              height={Math.max(12, chamberHeight - 12)}
              rx={dims.chamberRadius * 0.45}
              fill={`url(#${sheenId})`}
            />
            <Rect
              x={chamberWidth - 8}
              y={8}
              width={5}
              height={Math.max(10, chamberHeight - 16)}
              rx={2.5}
              fill={`url(#${rimId})`}
            />
            {[0.25, 0.5, 0.75].map((mark) => {
              const y = chamberHeight * mark;
              const tickLen = mark === 0.5 ? 10 : 6;
              return (
                <Line
                  key={mark}
                  x1={chamberWidth - tickLen - 4}
                  y1={y}
                  x2={chamberWidth - 4}
                  y2={y}
                  stroke={c.edge}
                  strokeOpacity={0.55}
                  strokeWidth={1}
                />
              );
            })}
          </Svg>
        </View>

        {/* Grounded 3D Metallic Pedestal Base */}
        <Svg width={baseWidth} height={dims.capHeight} viewBox={`0 0 ${baseWidth} ${dims.capHeight}`}>
          <Defs>
            <LinearGradient id={baseGradId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.raised} stopOpacity="1" />
              <Stop offset="1" stopColor={c.metal} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Path
            d={`M 3 1 H ${baseWidth - 3} L ${baseWidth - 1} ${dims.capHeight - 1} H 1 Z`}
            fill={`url(#${baseGradId})`}
            stroke={borderColor}
            strokeWidth={1}
          />
          <Line
            x1={6}
            y1={2.5}
            x2={baseWidth - 6}
            y2={2.5}
            stroke={isFunded ? c.champagne : c.ink}
            strokeOpacity={0.45}
            strokeWidth={1}
          />
        </Svg>
      </Animated.View>
    </View>
  );
});

/** 3D Brushed Gold Glass Capsule Showcase with suspended ₹ coin for the zero-goals state. */
export function LiquidJarsEmpty3D({ size = 116 }: { size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const floatY = useSharedValue(0);
  const sway = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      floatY.value = 0;
      sway.value = 0;
      return;
    }
    floatY.value = withRepeat(
      withSequence(
        withTiming(-4, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
        withTiming(2, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    sway.value = withRepeat(
      withSequence(
        withTiming(6, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
        withTiming(-6, { duration: 1900, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(floatY);
      cancelAnimation(sway);
    };
  }, [floatY, reduced, sway]);

  const coinStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: floatY.value },
      { perspective: 600 },
      { rotateY: `${sway.value}deg` },
    ],
  }));

  const glassGrad = `emptyJarGlass_${uid}`;
  const goldGrad = `emptyJarGold_${uid}`;
  const coinGrad = `emptyJarCoin_${uid}`;

  return (
    <View style={{ alignItems: 'center', paddingVertical: 6 }}>
      <Animated.View style={[{ marginBottom: -8, zIndex: 2 }, coinStyle]}>
        <Svg width={36} height={36} viewBox="0 0 36 36">
          <Defs>
            <LinearGradient id={coinGrad} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={c.champagne} stopOpacity="1" />
              <Stop offset="1" stopColor={c.amber} stopOpacity="0.9" />
            </LinearGradient>
          </Defs>
          <Circle cx={18} cy={18} r={14} fill={`url(#${coinGrad})`} stroke={c.ink} strokeOpacity={0.3} strokeWidth={1} />
          <Circle cx={18} cy={18} r={10.5} fill="none" stroke={c.canvas} strokeOpacity={0.35} strokeWidth={1} />
          <SvgText
            x={18}
            y={22.5}
            textAnchor="middle"
            fontSize={13}
            fontWeight="700"
            fill={c.canvas}
          >
            ₹
          </SvgText>
        </Svg>
      </Animated.View>

      <Svg width={size} height={size * 0.86} viewBox="0 0 112 96">
        <Defs>
          <LinearGradient id={goldGrad} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c.champagne} stopOpacity="0.95" />
            <Stop offset="1" stopColor={c.edge} stopOpacity="0.65" />
          </LinearGradient>
          <LinearGradient id={glassGrad} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c.ink} stopOpacity="0.22" />
            <Stop offset="1" stopColor={c.ink} stopOpacity="0.02" />
          </LinearGradient>
        </Defs>
        <Path d="M 36 8 H 76 L 79 16 H 33 Z" fill={`url(#${goldGrad})`} stroke={c.champagne} strokeWidth={1} />
        <Rect
          x={28}
          y={18}
          width={56}
          height={60}
          rx={22}
          fill={c.metal}
          stroke={c.edge}
          strokeWidth={1.5}
        />
        <Rect x={33} y={23} width={14} height={50} rx={7} fill={`url(#${glassGrad})`} />
        <Line x1={37} y1={44} x2={75} y2={44} stroke={c.edge} strokeDasharray="3 4" strokeWidth={1} />
        <Line x1={37} y1={60} x2={75} y2={60} stroke={c.champagne} strokeDasharray="4 4" strokeWidth={1.5} />
        <Path d="M 31 80 H 81 L 84 89 H 28 Z" fill={c.raised} stroke={c.edge} strokeWidth={1} />
      </Svg>
    </View>
  );
}

/** 3D tactile beveled keycap button (>=48x48dp). */
export function LiquidBevelKeycap({
  label,
  hintLabel,
  highlight = false,
  flex = false,
  onPress,
}: {
  label: string;
  hintLabel: string;
  highlight?: boolean;
  flex?: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hintLabel}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => ({
        flex: flex ? 1 : undefined,
        minHeight: 48,
        minWidth: 48,
        paddingHorizontal: 12,
        paddingVertical: 8,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: radius.control,
        backgroundColor: pressed ? c.metal : c.raised,
        borderWidth: 1,
        borderBottomWidth: pressed ? 1 : 3,
        borderColor: pressed || highlight ? c.champagne : c.edge,
        transform: [{ translateY: pressed ? 1.5 : 0 }],
      })}
    >
      <Text
        numberOfLines={1}
        style={[
          typeTokens.body,
          { color: highlight ? c.champagne : c.ink, fontWeight: '600', textAlign: 'center' },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Minimalist horizontal jar selector pills (rendered only when 2+ jars exist). */
export function LiquidJarSwitcher({
  jars,
  selectedId,
  onSelect,
}: {
  jars: readonly LiquidJarItem[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const c = useColors();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8 }}
    >
      {jars.map((jar) => {
        const selected = jar.id === selectedId;
        return (
          <Pressable
            key={jar.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              onSelect(jar.id);
            }}
            style={({ pressed }) => ({
              minHeight: 48,
              minWidth: 48,
              paddingHorizontal: 16,
              justifyContent: 'center',
              alignItems: 'center',
              borderRadius: 999,
              backgroundColor: pressed || selected ? c.canvas : c.metal,
              borderWidth: 1,
              borderColor: selected ? c.champagne : c.edge,
            })}
          >
            <Label tone={selected ? 'champagne' : 'ink'}>{jar.title}</Label>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Single centered Hick's Law 3D glass capsule showcase stage. */
export function LiquidJarStage3D({
  item,
  sensorActive,
  reduced,
  liquidTiltDeg,
  capsuleX,
  capsuleY,
  onEdit,
}: {
  item: LiquidJarItem;
  sensorActive: boolean;
  reduced: boolean;
  liquidTiltDeg: SharedValue<number>;
  capsuleX: SharedValue<number>;
  capsuleY: SharedValue<number>;
  onEdit: (id: string) => void;
}) {
  const c = useColors();

  const stageFrameStyle = useAnimatedStyle(() => {
    if (reduced) return {};
    return {
      transform: [
        { perspective: 800 },
        { rotateX: `${capsuleX.value}deg` },
        { rotateY: `${capsuleY.value}deg` },
      ],
    };
  });

  const glintStyle = useAnimatedStyle(() => {
    if (reduced) return {};
    return { transform: [{ translateX: capsuleY.value * 16 }] };
  });

  const isFunded = item.status === 'funded';
  const sensorText = reduced ? 'Reduced motion' : sensorActive ? 'Gyro live' : 'Flat';
  const statusLine = isFunded
    ? 'Goal met'
    : item.dailyPacePaise !== null && item.daysRemaining !== null
      ? `${money(item.dailyPacePaise)}/day · ${item.daysRemaining}d left`
      : `${money(item.remainingPaise)} left`;
  const syncBadge = item.linkedAccountName ? `Synced · ${item.linkedAccountName}` : null;

  return (
    <View style={{ padding: space.gutter, gap: 16, alignItems: 'center' }}>
      {/* Gyro-tilting brushed metal card backing — amounts stay still in foreground */}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            inset: 0,
            overflow: 'hidden',
            borderRadius: radius.card,
            backgroundColor: c.metal,
            borderWidth: 1,
            borderColor: isFunded ? c.champagne : c.edge,
          },
          stageFrameStyle,
        ]}
      >
        <Animated.View
          style={[
            {
              height: 1.5,
              width: '44%',
              alignSelf: 'center',
              backgroundColor: isFunded ? c.champagne : c.ink,
              opacity: 0.75,
            },
            glintStyle,
          ]}
        />
      </Animated.View>

      {/* Quiet top bar */}
      <View
        style={{
          width: '100%',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <Label small tone={sensorActive && !reduced ? 'champagne' : 'secondary'}>
          {sensorText}
        </Label>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit ${item.title}`}
          onPress={() => {
            void Haptics.selectionAsync().catch(() => {});
            onEdit(item.id);
          }}
          style={{
            minHeight: 48,
            minWidth: 48,
            paddingHorizontal: 12,
            justifyContent: 'center',
            alignItems: 'flex-end',
          }}
        >
          <Label small tone="champagne">
            Edit
          </Label>
        </Pressable>
      </View>

      {/* Centered hero 3D capsule */}
      <LiquidJarCapsule3D
        size="stage"
        item={item}
        liquidTiltDeg={liquidTiltDeg}
        capsuleX={capsuleX}
        capsuleY={capsuleY}
      />

      {/* Still, spacious typography beneath the capsule */}
      <View style={{ alignItems: 'center', gap: 4, paddingBottom: 8 }}>
        <Label small>{`${item.title} · ${item.percent}%`}</Label>
        {syncBadge && <Label small tone="champagne">{syncBadge}</Label>}
        <Amount hero value={item.savedPaise} />
        <Label small>{`of ${money(item.targetPaise)}`}</Label>
        <Label small tone={isFunded ? 'champagne' : 'secondary'}>
          {statusLine}
        </Label>
      </View>
    </View>
  );
}

/** Hick's Law pour bar: strictly 3 equal-width 3D beveled keycaps (2 presets + Custom). */
export function LiquidPourKeycapRow({
  item,
  onContribute,
}: {
  item: LiquidJarItem;
  onContribute: (item: LiquidJarItem, deltaPaise: number) => boolean;
}) {
  const [customOpen, setCustomOpen] = useState(false);
  const [customText, setCustomText] = useState('');
  const [customError, setCustomError] = useState('');

  useEffect(() => {
    setCustomOpen(false);
    setCustomText('');
    setCustomError('');
  }, [item.id]);

  const presets = item.quickTopUpPaise.slice(0, 2);

  function submitCustom() {
    const amountPaise = paise(customText);
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      setCustomError('Enter a positive rupee amount.');
      return;
    }
    setCustomError('');
    if (onContribute(item, amountPaise)) {
      setCustomText('');
      setCustomOpen(false);
    }
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {presets.map((delta) => (
          <LiquidBevelKeycap
            key={delta}
            flex
            label={`+${money(delta)}`}
            hintLabel={`Add ${money(delta)} to ${item.title}`}
            highlight={item.remainingPaise > 0 && delta === item.remainingPaise}
            onPress={() => onContribute(item, delta)}
          />
        ))}
        <LiquidBevelKeycap
          flex
          label={customOpen ? 'Cancel' : 'Custom'}
          hintLabel={
            customOpen
              ? `Cancel custom amount for ${item.title}`
              : `Add custom amount to ${item.title}`
          }
          highlight={customOpen}
          onPress={() => {
            setCustomError('');
            setCustomOpen((open) => !open);
          }}
        />
      </View>

      {customOpen && (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <AppInput
                label="Custom amount (₹)"
                value={customText}
                keyboardType="decimal-pad"
                placeholder="e.g. 250"
                onChangeText={(v) => {
                  setCustomError('');
                  setCustomText(v);
                }}
              />
            </View>
            <AppButton
              label="Pour"
              hintLabel={`Pour custom amount into ${item.title}`}
              onPress={submitCustom}
            />
          </View>
          <Problem text={customError} />
        </View>
      )}
    </View>
  );
}

/** Animated 3D Brushed Gold coin banner on jar pour / goal completion. */
export function LiquidJarToastBanner({ message }: { message: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const scale = useSharedValue(reduced ? 1 : 0.92);
  const opacity = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (!message) return;
    if (reduced) {
      scale.value = 1;
      opacity.value = 1;
      return;
    }
    scale.value = 0.92;
    opacity.value = 0;
    scale.value = withSpring(1, { damping: 14, stiffness: 240 });
    opacity.value = withTiming(1, { duration: 180 });
    return () => {
      cancelAnimation(scale);
      cancelAnimation(opacity);
    };
  }, [message, opacity, reduced, scale]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  if (!message) return null;

  const coinGrad = `toastCoin_${uid}`;

  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        {
          borderRadius: 12,
          padding: 12,
          backgroundColor: c.metal,
          borderWidth: 1,
          borderColor: c.champagne,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        },
        animStyle,
      ]}
    >
      <Svg width={26} height={26} viewBox="0 0 26 26">
        <Defs>
          <LinearGradient id={coinGrad} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c.champagne} stopOpacity="1" />
            <Stop offset="1" stopColor={c.amber} stopOpacity="0.9" />
          </LinearGradient>
        </Defs>
        <Circle cx={13} cy={13} r={11} fill={`url(#${coinGrad})`} />
        <SvgText
          x={13}
          y={17}
          textAnchor="middle"
          fontSize={11}
          fontWeight="700"
          fill={c.canvas}
        >
          ₹
        </SvgText>
      </Svg>
      <Label small tone="champagne">
        {message}
      </Label>
    </Animated.View>
  );
}

export function LiquidJarSectionTransition({
  index = 0,
  children,
}: PropsWithChildren<{ index?: number }>) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);
  const translateY = useSharedValue(reduced ? 0 : 12);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    const delay = Math.min(index, 6) * 55;
    opacity.value = withDelay(
      delay,
      withTiming(1, { duration: 200, easing: Easing.out(Easing.quad) }),
    );
    translateY.value = withDelay(delay, withSpring(0, { damping: 16, stiffness: 210 }));
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(translateY);
    };
  }, [index, opacity, reduced, translateY]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
