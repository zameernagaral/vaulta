import { memo, type PropsWithChildren, useCallback, useEffect, useId, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { Gyroscope } from 'expo-sensors';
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
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import {
  CHECKIN_NOTIFICATION_BODY,
  CHECKIN_NOTIFICATION_TITLE,
  DEFAULT_CHECKIN_TIME,
  formatCheckinTime,
  parseCheckinTime,
  type CheckinSummary,
} from '../services/checkin';
import { radius, type, useColors } from '../theme/tokens';
import { Label } from './ui';

const MINIMAL_PRESETS = ['21:00', '22:00', '23:00'] as const;
const CRISP_SPRING = { damping: 24, stiffness: 360, mass: 0.55 } as const;
const HAND_SPRING = { damping: 18, stiffness: 250, mass: 0.55 } as const;

const DIAL_TICKS = Array.from({ length: 12 }, (_, idx) => {
  const rad = ((idx * 30 - 90) * Math.PI) / 180;
  const inner = idx % 3 === 0 ? 31 : 34;
  const outer = 38;
  return {
    x1: 56 + Math.cos(rad) * inner,
    y1: 70 + Math.sin(rad) * inner,
    x2: 56 + Math.cos(rad) * outer,
    y2: 70 + Math.sin(rad) * outer,
    major: idx % 3 === 0,
  };
});

function triggerLightHaptic() {
  if (typeof Haptics.impactAsync === 'function') {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  } else {
    void Haptics.selectionAsync().catch(() => {});
  }
}

function eveningMoodPalette(time: string, active: boolean) {
  if (!active) {
    return { primary: '#9AA7B8', bright: '#DCE3EE', deep: '#354052', glow: '#6B778A' };
  }
  const parsed = parseCheckinTime(time);
  if (parsed && parsed.hour <= 21) {
    return { primary: '#FFC56A', bright: '#FFE7BD', deep: '#8B5410', glow: '#FFC56A' };
  }
  if (parsed && parsed.hour >= 23) {
    return { primary: '#D9B664', bright: '#FFF2C6', deep: '#5C3D0E', glow: '#E8C574' };
  }
  return { primary: '#E8C574', bright: '#FFF3C4', deep: '#7A4F12', glow: '#E8C574' };
}

/** Concise, human coaching summary for the 10 PM check-in. */
export function checkinCoachTip(checkin: CheckinSummary): string {
  if (checkin.loggedToday && checkin.enabled) {
    const noun = checkin.todayCount === 1 ? 'entry' : 'entries';
    return `Logged ${checkin.todayCount} ${noun} today — ${checkin.formattedTime} nudge protects your streak.`;
  }
  if (checkin.loggedToday && !checkin.enabled) {
    return 'Nice work logging today — turn on 10 PM check-in to keep it automatic.';
  }
  if (!checkin.loggedToday && checkin.enabled) {
    return `Quiet nudge set for ${checkin.formattedTime} — log cash or UPI in 10 seconds.`;
  }
  return 'One gentle nightly ping opens Quick Entry so nothing slips through.';
}

/** Calm UI-thread staggered entrance transition for minimalist sections. */
export function CheckinSectionTransition({
  index = 0,
  children,
}: PropsWithChildren<{ index?: number }>) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withDelay(index * 35, withSpring(1, CRISP_SPRING));
    return () => cancelAnimation(progress);
  }, [index, progress, reduced]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      { translateY: (1 - progress.value) * 10 },
      { scale: 0.98 + progress.value * 0.02 },
    ],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}

type BellProps = {
  size?: number;
  active?: boolean;
  animate?: boolean;
};

/** 3D extruded Brushed Gold medallion with chamfered thickness, crescent, and chime bell. */
export const CheckinBellEmblem3D = memo(function CheckinBellEmblem3D({
  size = 44,
  active = false,
  animate = false,
}: BellProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);
  const pop = useSharedValue(1);
  const prevActive = useRef(active);

  useEffect(() => {
    if (prevActive.current !== active) {
      prevActive.current = active;
      if (!reduced) {
        pop.value = withSequence(
          withTiming(0.86, { duration: 60, easing: Easing.out(Easing.quad) }),
          withSpring(1, { damping: 12, stiffness: 260 }),
        );
      }
    }
  }, [active, pop, reduced]);

  useEffect(() => {
    if (reduced || !active || !animate) {
      cancelAnimation(phase);
      phase.value = 0;
      return;
    }
    phase.value = withRepeat(
      withTiming(Math.PI * 2, { duration: 3600, easing: Easing.linear }),
      -1,
      false,
    );
    return () => {
      cancelAnimation(phase);
      cancelAnimation(pop);
    };
  }, [active, animate, phase, pop, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 540 },
      { translateY: Math.sin(phase.value) * -2.2 },
      { rotateY: Math.cos(phase.value) * 9 + 'deg' },
      { rotateZ: Math.sin(phase.value * 1.5) * 6 + 'deg' },
      { scale: pop.value },
    ],
  }));

  const edgeId = `checkinEdge_${uid}`;
  const rimId = `checkinRim_${uid}`;
  const faceId = `checkinFace_${uid}`;
  const bellId = `checkinBell_${uid}`;
  const height = Math.round((size * 68) / 64);

  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[{ width: size, height }, animStyle]}
      accessible={false}
    >
      <Svg width={size} height={height} viewBox="0 0 64 68">
        <Defs>
          <LinearGradient id={edgeId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor={active ? '#7C5114' : '#2A313D'} />
            <Stop offset="45%" stopColor={active ? '#EAC46E' : '#6A7586'} />
            <Stop offset="100%" stopColor={active ? '#6E4710' : '#252C37'} />
          </LinearGradient>
          <LinearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={active ? '#FFF2BE' : '#8E99AA'} />
            <Stop offset="50%" stopColor={active ? '#E8C574' : '#586273'} />
            <Stop offset="100%" stopColor={active ? '#8F611B' : '#2C3441'} />
          </LinearGradient>
          <LinearGradient id={faceId} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#262E3C" />
            <Stop offset="100%" stopColor="#10141C" />
          </LinearGradient>
          <LinearGradient id={bellId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={active ? '#FFF4C8' : '#B4BECC'} />
            <Stop offset="55%" stopColor={active ? '#E8C574' : '#737E8F'} />
            <Stop offset="100%" stopColor={active ? '#AD7822' : '#404958'} />
          </LinearGradient>
        </Defs>
        <Circle cx={32} cy={36} r={29.5} fill={`url(#${edgeId})`} />
        <Circle cx={32} cy={32} r={29.5} fill={`url(#${rimId})`} />
        <Circle cx={32} cy={32} r={25.5} fill={`url(#${faceId})`} />
        <Path
          d="M14 21C18.5 13 26.5 9.5 35 10.5"
          fill="none"
          stroke={active ? '#FFF6D4' : '#BBC3CF'}
          strokeWidth={1.6}
          strokeLinecap="round"
          opacity={0.75}
        />
        <Circle cx={20} cy={19} r={1.3} fill={active ? '#FFF2BE' : '#8491A2'} />
        <Circle cx={49} cy={22} r={1.1} fill={active ? '#E8C574' : '#68707B'} />
        <Path
          d="M44.5 15.5C41.8 17 40.5 20.2 41.8 23C43.1 25.8 46.3 27 49 25.7C47.5 28 44.7 29.1 42.1 28C39.1 26.6 37.8 23.1 39.2 20.1C40.1 17.8 42.2 16.2 44.5 15.5Z"
          fill={active ? '#E8C574' : '#8491A2'}
        />
        <Path
          d="M32 19C26.7 19 23 23 23 28.4V35.5L20 40.3H44L41 35.5V28.4C41 23 37.3 19 32 19Z"
          fill={`url(#${bellId})`}
        />
        <Circle cx={32} cy={44} r={3.1} fill={active ? '#FFF2BE' : '#8491A2'} />
      </Svg>
    </Animated.View>
  );
});

/** Minimal 3D lunar chime token for the quiet preview whisper pill. */
export const CheckinMoonCapsule3D = memo(function CheckinMoonCapsule3D({
  size = 26,
  time = DEFAULT_CHECKIN_TIME,
  active = false,
}: {
  size?: number;
  time?: string;
  active?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const pal = eveningMoodPalette(time, active);
  const rimId = `moonRim_${uid}`;
  const coreId = `moonCore_${uid}`;
  const crescentId = `moonCr_${uid}`;

  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Defs>
          <LinearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={pal.bright} />
            <Stop offset="55%" stopColor={pal.primary} />
            <Stop offset="100%" stopColor={pal.deep} />
          </LinearGradient>
          <LinearGradient id={coreId} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#252D3B" />
            <Stop offset="100%" stopColor="#0E131B" />
          </LinearGradient>
          <LinearGradient id={crescentId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={pal.bright} />
            <Stop offset="100%" stopColor={pal.primary} />
          </LinearGradient>
        </Defs>
        <Rect x={4} y={7} width={40} height={38} rx={14} fill={pal.deep} opacity={0.85} />
        <Rect x={4} y={4} width={40} height={38} rx={14} fill={`url(#${rimId})`} />
        <Rect x={7} y={7} width={34} height={32} rx={11} fill={`url(#${coreId})`} />
        <Path
          d="M27.5 14C23.4 15.4 21.3 19.7 22.8 23.8C24.3 27.9 28.6 30 32.7 28.5C30.4 31.8 26.2 33.4 22.3 31.9C17.6 30.1 15.3 24.8 17.1 20.1C18.5 16.5 22.7 13.8 27.5 14Z"
          fill={`url(#${crescentId})`}
        />
        <Circle cx={31} cy={17} r={1.8} fill={pal.bright} />
      </Svg>
    </View>
  );
});

/** Celebratory golden radial burst overlay when enabling the nightly check-in. */
export const CheckinActivationBurst = memo(function CheckinActivationBurst({
  trigger,
}: {
  trigger: number;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const burst = useSharedValue(0);

  useEffect(() => {
    if (!trigger || reduced) return;
    burst.value = 0;
    burst.value = withTiming(1, { duration: 540, easing: Easing.out(Easing.cubic) });
    return () => cancelAnimation(burst);
  }, [burst, reduced, trigger]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: burst.value > 0 && burst.value < 1 ? (1 - burst.value) * 0.85 : 0,
    transform: [{ scale: 0.6 + burst.value * 1.25 }],
  }));

  const innerRingStyle = useAnimatedStyle(() => ({
    opacity: burst.value > 0 && burst.value < 1 ? (1 - burst.value) * 0.55 : 0,
    transform: [{ scale: 0.78 + burst.value * 0.75 }],
  }));

  if (!trigger || reduced) return null;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 6,
        alignSelf: 'center',
        width: 176,
        height: 176,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Animated.View
        style={[
          {
            position: 'absolute',
            width: 140,
            height: 140,
            borderRadius: 70,
            borderWidth: 2,
            borderColor: c.champagne,
          },
          ringStyle,
        ]}
      />
      <Animated.View
        style={[
          {
            position: 'absolute',
            width: 112,
            height: 112,
            borderRadius: 56,
            borderWidth: 1.5,
            borderColor: '#FFF3C4',
          },
          innerRingStyle,
        ]}
      />
    </View>
  );
});

/**
 * Interactive 3D Brushed Gold pocket-watch horology centerpiece.
 * Uses a single GPU clock (`phase`) and Android hardware texture caching for locked 60/120fps.
 */
export const NightChronoDial3D = memo(function NightChronoDial3D({
  size = 136,
  time,
  active = false,
  onChime,
}: {
  size?: number;
  time: string;
  active?: boolean;
  onChime?: () => void;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const parsed = parseCheckinTime(time) ?? { hour: 22, minute: 0 };
  const targetHourAngle = ((parsed.hour % 12) + parsed.minute / 60) * 30;
  const targetMinuteAngle = parsed.minute * 6;
  const pal = eveningMoodPalette(time, active);

  const hourAngle = useSharedValue(reduced ? targetHourAngle : targetHourAngle - 24);
  const minuteAngle = useSharedValue(reduced ? targetMinuteAngle : targetMinuteAngle - 45);
  const phase = useSharedValue(0);
  const chimePop = useSharedValue(1);
  const chimeRipple = useSharedValue(0);

  useEffect(() => {
    hourAngle.value = reduced ? targetHourAngle : withSpring(targetHourAngle, HAND_SPRING);
    minuteAngle.value = reduced ? targetMinuteAngle : withSpring(targetMinuteAngle, HAND_SPRING);
    return () => {
      cancelAnimation(hourAngle);
      cancelAnimation(minuteAngle);
    };
  }, [hourAngle, minuteAngle, reduced, targetHourAngle, targetMinuteAngle]);

  useEffect(() => {
    if (reduced || !active) {
      cancelAnimation(phase);
      phase.value = 0;
      return;
    }
    phase.value = withRepeat(
      withTiming(Math.PI * 2, { duration: 5400, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(phase);
  }, [active, phase, reduced]);

  const handleChimeTap = () => {
    triggerLightHaptic();
    if (!reduced) {
      chimePop.value = withSequence(
        withTiming(0.93, { duration: 50, easing: Easing.out(Easing.quad) }),
        withSpring(1, CRISP_SPRING),
      );
      chimeRipple.value = 0;
      chimeRipple.value = withTiming(1, { duration: 480, easing: Easing.out(Easing.quad) });
    }
    onChime?.();
  };

  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 680 },
      { translateY: Math.sin(phase.value) * -3 },
      { rotateY: Math.cos(phase.value) * 8 + 'deg' },
      { rotateX: '7deg' },
      { scale: chimePop.value },
    ],
  }));

  const pedestalShadowStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: 1 - Math.sin(phase.value) * 0.08 }],
    opacity: 0.42 - Math.sin(phase.value) * 0.08,
  }));

  const orbitStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 640 },
      { rotateX: '70deg' },
      { rotateZ: (phase.value * 180) / Math.PI + 'deg' },
    ],
  }));

  const rippleStyle = useAnimatedStyle(() => ({
    opacity: chimeRipple.value > 0 && chimeRipple.value < 1 ? (1 - chimeRipple.value) * 0.72 : 0,
    transform: [{ scale: 0.85 + chimeRipple.value * 0.48 }],
  }));

  const hourHandStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: hourAngle.value + 'deg' }],
  }));

  const minuteHandStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: minuteAngle.value + 'deg' }],
  }));

  const secondHandStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: (phase.value * 180) / Math.PI + 'deg' }],
  }));

  const stageWidth = Math.round(size * 1.32);
  const watchHeight = Math.round((size * 124) / 112);
  const stageHeight = watchHeight + 24;
  const centerY = (watchHeight * 70) / 124;

  const caseEdgeId = `dialEdge_${uid}`;
  const bezelId = `dialBezel_${uid}`;
  const faceId = `dialFace_${uid}`;
  const glowId = `dialGlow_${uid}`;
  const pedestalId = `dialPed_${uid}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`3D check-in watch set to ${formatCheckinTime(time)}`}
      accessibilityHint="Tap to chime"
      onPress={handleChimeTap}
      style={{
        width: stageWidth,
        height: stageHeight,
        alignItems: 'center',
        justifyContent: 'flex-start',
      }}
    >
      {/* 3D Orbiting starlight halo */}
      <Animated.View
        pointerEvents="none"
        renderToHardwareTextureAndroid
        style={[
          {
            position: 'absolute',
            top: centerY - size * 0.58,
            width: size * 1.16,
            height: size * 1.16,
            borderRadius: size * 0.58,
            borderWidth: 1.2,
            borderColor: active ? pal.primary : c.edge,
            opacity: active ? 0.52 : 0.2,
          },
          orbitStyle,
        ]}
      >
        <View
          style={{
            position: 'absolute',
            top: -4,
            left: '50%',
            marginLeft: -4,
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: active ? pal.bright : c.secondary,
          }}
        />
      </Animated.View>

      {/* Tap-to-chime expanding acoustic ripple */}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: centerY - size * 0.45,
            width: size * 0.9,
            height: size * 0.9,
            borderRadius: size * 0.45,
            borderWidth: 1.8,
            borderColor: pal.bright,
          },
          rippleStyle,
        ]}
      />

      {/* 3D Pocket-watch body */}
      <Animated.View
        renderToHardwareTextureAndroid
        style={[{ width: size, height: watchHeight }, bodyStyle]}
      >
        <Svg width={size} height={watchHeight} viewBox="0 0 112 124">
          <Defs>
            <LinearGradient id={caseEdgeId} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor={pal.deep} />
              <Stop offset="45%" stopColor={pal.primary} />
              <Stop offset="100%" stopColor={pal.deep} />
            </LinearGradient>
            <LinearGradient id={bezelId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={pal.bright} />
              <Stop offset="52%" stopColor={pal.primary} />
              <Stop offset="100%" stopColor={pal.deep} />
            </LinearGradient>
            <LinearGradient id={faceId} x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#202836" />
              <Stop offset="100%" stopColor="#0A0E15" />
            </LinearGradient>
            <RadialGradient id={glowId} cx="50%" cy="56%" r="50%">
              <Stop offset="0%" stopColor={pal.glow} stopOpacity={active ? 0.28 : 0.08} />
              <Stop offset="100%" stopColor={pal.glow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={56} cy={70} r={54} fill={`url(#${glowId})`} />
          <Circle
            cx={56}
            cy={12}
            r={8}
            fill="none"
            stroke={`url(#${bezelId})`}
            strokeWidth={3.5}
          />
          <Rect x={49} y={17} width={14} height={8} rx={3} fill={`url(#${caseEdgeId})`} />
          <Circle cx={56} cy={76} r={46} fill={`url(#${caseEdgeId})`} />
          <Circle cx={56} cy={70} r={46} fill={`url(#${bezelId})`} />
          <Circle cx={56} cy={70} r={40} fill={`url(#${faceId})`} />
          <Circle
            cx={56}
            cy={70}
            r={30}
            fill="none"
            stroke={active ? pal.primary : '#4B5565'}
            strokeWidth={0.75}
            opacity={0.35}
          />
          <Path
            d="M24 44C32 30 48 24 66 26"
            fill="none"
            stroke={active ? '#FFF6D8' : '#C6CEDB'}
            strokeWidth={2.2}
            strokeLinecap="round"
            opacity={0.82}
          />
          {DIAL_TICKS.map((t, i) => (
            <Line
              key={i}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.major ? (active ? pal.primary : '#BBC3CF') : '#5B6576'}
              strokeWidth={t.major ? 2.2 : 1.3}
              strokeLinecap="round"
            />
          ))}
          <Path
            d="M44 50C41.8 51.3 40.8 54 41.9 56.3C43 58.6 45.7 59.6 48 58.5C46.7 60.4 44.3 61.3 42.1 60.4C39.6 59.3 38.5 56.3 39.7 53.8C40.5 51.9 42.1 50.6 44 50Z"
            fill={active ? pal.primary : '#8491A2'}
            opacity={0.88}
          />
          <Circle cx={68} cy={52} r={1.2} fill={active ? pal.bright : '#7E8A9C'} opacity={0.85} />
          <Circle cx={72} cy={57} r={0.9} fill={active ? pal.primary : '#68707B'} opacity={0.7} />
        </Svg>

        {/* Hour hand */}
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: size / 2 - 2,
              top: centerY - size * 0.2,
              width: 4,
              height: size * 0.4,
              alignItems: 'center',
            },
            hourHandStyle,
          ]}
        >
          <View
            style={{
              width: 3.5,
              height: size * 0.21,
              borderRadius: 2,
              backgroundColor: active ? '#FFF2BE' : c.ink,
            }}
          />
        </Animated.View>

        {/* Minute hand */}
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: size / 2 - 1.5,
              top: centerY - size * 0.28,
              width: 3,
              height: size * 0.56,
              alignItems: 'center',
            },
            minuteHandStyle,
          ]}
        >
          <View
            style={{
              width: 2.2,
              height: size * 0.29,
              borderRadius: 2,
              backgroundColor: active ? pal.primary : c.secondary,
            }}
          />
        </Animated.View>

        {/* Sweeping luminous second hand */}
        {active && !reduced && (
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                left: size / 2 - 0.75,
                top: centerY - size * 0.3,
                width: 1.5,
                height: size * 0.6,
                alignItems: 'center',
              },
              secondHandStyle,
            ]}
          >
            <View
              style={{
                width: 1.2,
                height: size * 0.34,
                borderRadius: 1,
                backgroundColor: pal.bright,
                opacity: 0.78,
              }}
            />
          </Animated.View>
        )}

        {/* Center jewel pin */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: size / 2 - 4,
            top: centerY - 4,
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: active ? '#FFF2BE' : c.secondary,
            borderWidth: 1.5,
            borderColor: '#12161E',
          }}
        />
      </Animated.View>

      {/* 3D Sculptural Pedestal */}
      <View
        pointerEvents="none"
        style={{
          marginTop: -6,
          width: stageWidth * 0.72,
          height: 24,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Svg width={stageWidth * 0.72} height={24} viewBox="0 0 110 24">
          <Defs>
            <LinearGradient id={pedestalId} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#141923" />
              <Stop offset="50%" stopColor={active ? pal.primary : '#647082'} />
              <Stop offset="100%" stopColor="#141923" />
            </LinearGradient>
          </Defs>
          <Ellipse cx={55} cy={15} rx={48} ry={7.5} fill="#080B10" opacity={0.55} />
          <Ellipse
            cx={55}
            cy={12}
            rx={42}
            ry={6.5}
            fill="#1B2230"
            stroke={`url(#${pedestalId})`}
            strokeWidth={1.2}
          />
        </Svg>
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: 8,
              width: stageWidth * 0.38,
              height: 6,
              borderRadius: 3,
              backgroundColor: active ? pal.primary : '#0B0E14',
            },
            pedestalShadowStyle,
          ]}
        />
      </View>
    </Pressable>
  );
});

/**
 * Open, borderless minimalist 3D centerpiece with gyroscope parallax.
 * Strictly 3 elements: 3D watch stage, hero time + 1-line status, and quiet preview pill.
 */
export const CheckinHeroCard = memo(function CheckinHeroCard({
  checkin,
  selectedTime,
  celebrationTrigger = 0,
  onPreviewPress,
}: {
  checkin: CheckinSummary;
  selectedTime?: string;
  celebrationTrigger?: number;
  onPreviewPress?: () => void;
}) {
  const c = useColors();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);
  const timeScale = useSharedValue(1);
  const dialTime = selectedTime ?? checkin.time ?? DEFAULT_CHECKIN_TIME;
  const prevTime = useRef(dialTime);
  const chimeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [chimeHint, setChimeHint] = useState(false);

  useEffect(() => {
    return () => {
      if (chimeTimer.current) clearTimeout(chimeTimer.current);
    };
  }, []);

  useEffect(() => {
    if (prevTime.current !== dialTime) {
      prevTime.current = dialTime;
      if (!reduced) {
        timeScale.value = withSequence(
          withTiming(0.92, { duration: 60, easing: Easing.out(Easing.quad) }),
          withSpring(1, CRISP_SPRING),
        );
      }
    }
  }, [dialTime, reduced, timeScale]);

  useEffect(() => {
    if (reduced || !focused) {
      tiltX.value = 0;
      tiltY.value = 0;
      return;
    }
    let live = true;
    let sub: { remove: () => void } | undefined;
    const stop = () => {
      sub?.remove();
      sub = undefined;
      tiltX.value = 0;
      tiltY.value = 0;
    };
    async function start() {
      try {
        if (
          !(await Gyroscope.isAvailableAsync()) ||
          !live ||
          sub ||
          AppState.currentState !== 'active'
        )
          return;
        Gyroscope.setUpdateInterval(60);
        const clampTilt = (v: number) => {
          const clean = Math.abs(v) < 0.04 ? 0 : v;
          return withTiming(Math.min(4.5, Math.max(-4.5, clean * 3.5)), {
            duration: 110,
            easing: Easing.out(Easing.quad),
          });
        };
        sub = Gyroscope.addListener((event) => {
          tiltX.value = clampTilt(event.x);
          tiltY.value = clampTilt(event.y);
        });
      } catch {
        stop();
      }
    }
    void start();
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void start();
      else stop();
    });
    return () => {
      live = false;
      appSub.remove();
      stop();
    };
  }, [focused, reduced, tiltX, tiltY]);

  const stageTiltStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 860 },
      { rotateX: tiltX.value + 'deg' },
      { rotateY: tiltY.value + 'deg' },
    ],
  }));

  const timeAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: timeScale.value }],
  }));

  const handleWatchChime = useCallback(() => {
    setChimeHint(true);
    if (chimeTimer.current) clearTimeout(chimeTimer.current);
    chimeTimer.current = setTimeout(() => setChimeHint(false), 1200);
  }, []);

  return (
    <View style={{ alignItems: 'center', paddingTop: 12, paddingBottom: 8, gap: 18 }}>
      {/* Floating borderless 3D Watch Stage */}
      <Animated.View style={[{ alignItems: 'center' }, stageTiltStyle]}>
        <CheckinActivationBurst trigger={celebrationTrigger} />
        <NightChronoDial3D
          size={136}
          time={dialTime}
          active={checkin.enabled}
          onChime={handleWatchChime}
        />
      </Animated.View>

      {/* Hero Time + 1-line calm status */}
      <View style={{ alignItems: 'center', gap: 4 }}>
        <Animated.Text
          style={[
            type.amount,
            type.numeric,
            {
              fontSize: 36,
              lineHeight: 42,
              textAlign: 'center',
              color: checkin.enabled ? c.champagne : c.ink,
            },
            timeAnimStyle,
          ]}
        >
          {formatCheckinTime(dialTime)}
        </Animated.Text>
        <Label small tone={checkin.enabled ? 'champagne' : 'secondary'}>
          {chimeHint
            ? 'Chime ready · Opens Quick Entry'
            : checkin.enabled
              ? checkin.nextFireLabel
              : 'Off'}
        </Label>
      </View>

      {/* Quiet whisper preview pill */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${CHECKIN_NOTIFICATION_TITLE}: ${CHECKIN_NOTIFICATION_BODY}`}
        accessibilityHint="Opens Quick Entry"
        disabled={!onPreviewPress}
        onPress={() => {
          triggerLightHaptic();
          onPreviewPress?.();
        }}
        style={({ pressed }) => ({
          minHeight: 48,
          paddingHorizontal: 16,
          paddingVertical: 10,
          borderRadius: 999,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          backgroundColor: pressed ? c.raised : c.metal,
          borderWidth: 1,
          borderColor: pressed || checkin.enabled ? c.champagne : c.edge,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        })}
      >
        <CheckinMoonCapsule3D size={24} time={dialTime} active={checkin.enabled} />
        <Label small tone="ink">
          {CHECKIN_NOTIFICATION_BODY}
        </Label>
      </Pressable>
    </View>
  );
});

/** Pure Hick's Law 3-choice 3D beveled keycap row (>=48dp targets, zero clutter). */
export const CheckinKeycapPresetGrid = memo(function CheckinKeycapPresetGrid({
  value,
  onChange,
  disabled = false,
}: {
  value: string;
  onChange: (time: string) => void;
  disabled?: boolean;
}) {
  const c = useColors();

  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {MINIMAL_PRESETS.map((preset) => {
        const selected = preset === value;
        return (
          <Pressable
            key={preset}
            accessibilityRole="button"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => {
              triggerLightHaptic();
              onChange(preset);
            }}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 54,
              paddingHorizontal: 8,
              paddingVertical: 12,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed || selected ? c.canvas : c.metal,
              borderRadius: 14,
              borderWidth: 1,
              borderTopWidth: selected ? 1.5 : 1,
              borderBottomWidth: pressed ? 1 : 3,
              borderColor: selected ? c.champagne : c.edge,
              transform: [{ scale: pressed ? 0.96 : 1 }, { translateY: pressed ? 1.5 : 0 }],
            })}
          >
            <Text
              style={[
                type.body,
                type.numeric,
                {
                  textAlign: 'center',
                  color: selected ? c.champagne : c.ink,
                  fontWeight: '700',
                },
              ]}
            >
              {formatCheckinTime(preset)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
});

/** Spring-animated quiet confirmation toast for schedule changes. */
export const CheckinSuccessBanner = memo(function CheckinSuccessBanner({
  text,
  active,
}: {
  text: string;
  active: boolean;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const scale = useSharedValue(reduced ? 1 : 0.94);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!text) {
      opacity.value = 0;
      return;
    }
    if (reduced) {
      scale.value = 1;
      opacity.value = 1;
      return;
    }
    scale.value = 0.94;
    opacity.value = 0;
    scale.value = withSpring(1, CRISP_SPRING);
    opacity.value = withTiming(1, { duration: 180 });
    return () => {
      cancelAnimation(scale);
      cancelAnimation(opacity);
    };
  }, [opacity, reduced, scale, text]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  if (!text) return null;

  return (
    <Animated.View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          backgroundColor: c.metal,
          borderRadius: radius.control,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderWidth: 1,
          borderColor: active ? c.champagne : c.edge,
        },
        animStyle,
      ]}
    >
      <Text style={{ color: active ? c.champagne : c.secondary, fontSize: 15, fontWeight: '700' }}>
        {active ? '✓' : '•'}
      </Text>
      <Label small tone={active ? 'champagne' : 'secondary'}>
        {text}
      </Label>
    </Animated.View>
  );
});
