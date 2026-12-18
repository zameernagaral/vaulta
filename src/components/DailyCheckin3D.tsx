import { type PropsWithChildren, useEffect, useId, useRef } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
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
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import {
  CHECKIN_NOTIFICATION_BODY,
  CHECKIN_NOTIFICATION_TITLE,
  DEFAULT_CHECKIN_TIME,
  formatCheckinTime,
  parseCheckinTime,
  type CheckinSummary,
} from '../services/checkin';
import { radius, space, type, useColors } from '../theme/tokens';
import { Label } from './ui';

const MINIMAL_PRESETS = ['21:00', '22:00', '23:00'] as const;

/** Concise, human coaching summary for the 10 PM check-in hero. */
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

/** Staggered UI-thread entrance transition for check-in sections. */
export function CheckinSectionTransition({
  index = 0,
  children,
}: PropsWithChildren<{ index?: number }>) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(reduced ? 1 : 0);
  const translateY = useSharedValue(reduced ? 0 : 14);

  useEffect(() => {
    if (reduced) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    const delay = index * 65;
    opacity.value = withDelay(delay, withTiming(1, { duration: 240, easing: Easing.out(Easing.quad) }));
    translateY.value = withDelay(
      delay,
      withSpring(0, { damping: 16, stiffness: 210 }),
    );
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

type BellProps = {
  size?: number;
  active?: boolean;
  animate?: boolean;
};

/** 3D extruded Brushed Gold medallion with chamfered thickness, crescent, and chime bell. */
export function CheckinBellEmblem3D({ size = 44, active = false, animate = false }: BellProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reduced = useReducedMotion();
  const sway = useSharedValue(0);
  const chime = useSharedValue(0);
  const float = useSharedValue(0);
  const pop = useSharedValue(1);
  const prevActive = useRef(active);

  useEffect(() => {
    if (prevActive.current !== active) {
      prevActive.current = active;
      if (!reduced) {
        pop.value = 0.86;
        pop.value = withSpring(1, { damping: 12, stiffness: 260 });
      }
    }
  }, [active, pop, reduced]);

  useEffect(() => {
    if (reduced || !active || !animate) {
      sway.value = 0;
      chime.value = 0;
      float.value = 0;
      return;
    }
    sway.value = withRepeat(
      withSequence(
        withTiming(10, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
        withTiming(-10, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    chime.value = withRepeat(
      withSequence(
        withTiming(7, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
        withTiming(-7, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    float.value = withRepeat(
      withSequence(
        withTiming(-2.5, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
        withTiming(2, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(sway);
      cancelAnimation(chime);
      cancelAnimation(float);
      cancelAnimation(pop);
    };
  }, [active, animate, chime, float, pop, reduced, sway]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 540 },
      { translateY: float.value },
      { rotateY: sway.value + 'deg' },
      { rotateZ: chime.value + 'deg' },
      { scale: pop.value },
    ],
  }));

  const edgeId = `checkinEdge_${uid}`;
  const rimId = `checkinRim_${uid}`;
  const faceId = `checkinFace_${uid}`;
  const bellId = `checkinBell_${uid}`;
  const height = Math.round((size * 68) / 64);

  return (
    <Animated.View style={[{ width: size, height }, animStyle]} accessible={false}>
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
        {/* 3D chamfered lower thickness */}
        <Circle cx={32} cy={36} r={29.5} fill={`url(#${edgeId})`} />
        <Circle cx={32} cy={32} r={29.5} fill={`url(#${rimId})`} />
        <Circle cx={32} cy={32} r={25.5} fill={`url(#${faceId})`} />
        {/* Specular top glint arc */}
        <Path
          d="M14 21C18.5 13 26.5 9.5 35 10.5"
          fill="none"
          stroke={active ? '#FFF6D4' : '#BBC3CF'}
          strokeWidth={1.6}
          strokeLinecap="round"
          opacity={0.75}
        />
        {/* Starlight dots */}
        <Circle cx={20} cy={19} r={1.3} fill={active ? '#FFF2BE' : '#8491A2'} />
        <Circle cx={49} cy={22} r={1.1} fill={active ? '#E8C574' : '#68707B'} />
        {/* Crescent moon */}
        <Path
          d="M44.5 15.5C41.8 17 40.5 20.2 41.8 23C43.1 25.8 46.3 27 49 25.7C47.5 28 44.7 29.1 42.1 28C39.1 26.6 37.8 23.1 39.2 20.1C40.1 17.8 42.2 16.2 44.5 15.5Z"
          fill={active ? '#E8C574' : '#8491A2'}
        />
        {/* Bell dome */}
        <Path
          d="M32 19C26.7 19 23 23 23 28.4V35.5L20 40.3H44L41 35.5V28.4C41 23 37.3 19 32 19Z"
          fill={`url(#${bellId})`}
        />
        <Circle cx={32} cy={44} r={3.1} fill={active ? '#FFF2BE' : '#8491A2'} />
      </Svg>
    </Animated.View>
  );
}

/**
 * 3D extruded Brushed Gold pocket-watch dial whose hands spring-rotate to the chosen check-in time.
 */
export function NightChronoDial3D({
  size = 76,
  time,
  active = false,
}: {
  size?: number;
  time: string;
  active?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = useColors();
  const reduced = useReducedMotion();
  const parsed = parseCheckinTime(time) ?? { hour: 22, minute: 0 };
  const targetHourAngle = ((parsed.hour % 12) + parsed.minute / 60) * 30;
  const targetMinuteAngle = parsed.minute * 6;

  const hourAngle = useSharedValue(reduced ? targetHourAngle : 0);
  const minuteAngle = useSharedValue(reduced ? targetMinuteAngle : 0);
  const float = useSharedValue(0);
  const sway = useSharedValue(0);
  const pulse = useSharedValue(0);

  useEffect(() => {
    hourAngle.value = reduced
      ? targetHourAngle
      : withSpring(targetHourAngle, { damping: 14, stiffness: 150 });
    minuteAngle.value = reduced
      ? targetMinuteAngle
      : withSpring(targetMinuteAngle, { damping: 13, stiffness: 165 });
    return () => {
      cancelAnimation(hourAngle);
      cancelAnimation(minuteAngle);
    };
  }, [hourAngle, minuteAngle, reduced, targetHourAngle, targetMinuteAngle]);

  useEffect(() => {
    if (reduced || !active) {
      float.value = 0;
      sway.value = 0;
      pulse.value = 0;
      return;
    }
    float.value = withRepeat(
      withSequence(
        withTiming(-2.5, { duration: 1700, easing: Easing.inOut(Easing.quad) }),
        withTiming(2, { duration: 1700, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    sway.value = withRepeat(
      withSequence(
        withTiming(7, { duration: 2100, easing: Easing.inOut(Easing.quad) }),
        withTiming(-7, { duration: 2100, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 0 }),
      ),
      -1,
      false,
    );
    return () => {
      cancelAnimation(float);
      cancelAnimation(sway);
      cancelAnimation(pulse);
    };
  }, [active, float, pulse, reduced, sway]);

  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 620 },
      { translateY: float.value },
      { rotateY: sway.value + 'deg' },
      { rotateX: '7deg' },
    ],
  }));

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: active && !reduced ? (1 - pulse.value) * 0.45 : 0,
    transform: [{ scale: 0.92 + pulse.value * 0.24 }],
  }));

  const hourHandStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: hourAngle.value + 'deg' }],
  }));

  const minuteHandStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: minuteAngle.value + 'deg' }],
  }));

  const height = Math.round((size * 124) / 112);
  const centerY = (height * 70) / 124;
  const caseEdgeId = `dialEdge_${uid}`;
  const bezelId = `dialBezel_${uid}`;
  const faceId = `dialFace_${uid}`;

  const ticks = Array.from({ length: 12 }, (_, idx) => {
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

  return (
    <View
      style={{ width: size, height, alignItems: 'center', justifyContent: 'center' }}
      accessible={false}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: centerY - size * 0.42,
            width: size * 0.84,
            height: size * 0.84,
            borderRadius: size * 0.42,
            borderWidth: 1.5,
            borderColor: c.champagne,
          },
          pulseStyle,
        ]}
      />
      <Animated.View style={[{ width: size, height }, bodyStyle]}>
        <Svg width={size} height={height} viewBox="0 0 112 124">
          <Defs>
            <LinearGradient id={caseEdgeId} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor={active ? '#7A4F12' : '#2D3542'} />
              <Stop offset="45%" stopColor={active ? '#E8C574' : '#737E90'} />
              <Stop offset="100%" stopColor={active ? '#66400C' : '#232A35'} />
            </LinearGradient>
            <LinearGradient id={bezelId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={active ? '#FFF3C4' : '#96A1B2'} />
              <Stop offset="52%" stopColor={active ? '#E8C574' : '#5E687A'} />
              <Stop offset="100%" stopColor={active ? '#9C6B1D' : '#2B3340'} />
            </LinearGradient>
            <LinearGradient id={faceId} x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#1D2430" />
              <Stop offset="100%" stopColor="#0C1017" />
            </LinearGradient>
          </Defs>
          {/* Pocket-watch crown & bow ring */}
          <Circle
            cx={56}
            cy={12}
            r={8}
            fill="none"
            stroke={`url(#${bezelId})`}
            strokeWidth={3.5}
          />
          <Rect x={49} y={17} width={14} height={8} rx={3} fill={`url(#${caseEdgeId})`} />
          {/* 3D extruded lower case bevel */}
          <Circle cx={56} cy={76} r={46} fill={`url(#${caseEdgeId})`} />
          {/* Brushed Gold bezel */}
          <Circle cx={56} cy={70} r={46} fill={`url(#${bezelId})`} />
          {/* Obsidian dial face */}
          <Circle cx={56} cy={70} r={40} fill={`url(#${faceId})`} />
          {/* Specular bezel rim arc */}
          <Path
            d="M24 44C32 30 48 24 66 26"
            fill="none"
            stroke={active ? '#FFF6D8' : '#C6CEDB'}
            strokeWidth={2}
            strokeLinecap="round"
            opacity={0.75}
          />
          {/* Hour markers */}
          {ticks.map((t, i) => (
            <Line
              key={i}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.major ? (active ? '#E8C574' : '#BBC3CF') : '#5B6576'}
              strokeWidth={t.major ? 2.2 : 1.3}
              strokeLinecap="round"
            />
          ))}
          {/* Crescent moon inside dial */}
          <Path
            d="M44 50C41.8 51.3 40.8 54 41.9 56.3C43 58.6 45.7 59.6 48 58.5C46.7 60.4 44.3 61.3 42.1 60.4C39.6 59.3 38.5 56.3 39.7 53.8C40.5 51.9 42.1 50.6 44 50Z"
            fill={active ? '#E8C574' : '#8491A2'}
            opacity={0.85}
          />
        </Svg>

        {/* Spring-animated hour hand */}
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

        {/* Spring-animated minute hand */}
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
              backgroundColor: active ? c.champagne : c.secondary,
            }}
          />
        </Animated.View>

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
    </View>
  );
}

/** Minimalist gyroscope-tilting Brushed Gold centerpiece for the nightly check-in. */
export function CheckinHeroCard({
  checkin,
  selectedTime,
  onPreviewPress,
}: {
  checkin: CheckinSummary;
  selectedTime?: string;
  onPreviewPress?: () => void;
}) {
  const c = useColors();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);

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
        Gyroscope.setUpdateInterval(32);
        const clampTilt = (v: number) =>
          withSpring(Math.min(4, Math.max(-4, v * 4)), { overshootClamping: true });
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

  const cardStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 820 },
      { rotateX: tiltX.value + 'deg' },
      { rotateY: tiltY.value + 'deg' },
    ],
  }));

  const glintStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tiltY.value * 22 }],
  }));

  const dialTime = selectedTime ?? checkin.time ?? DEFAULT_CHECKIN_TIME;

  return (
    <Animated.View
      style={[
        {
          backgroundColor: c.metal,
          borderRadius: radius.card,
          paddingHorizontal: space.gutter,
          paddingVertical: 20,
          gap: 14,
          alignItems: 'center',
          overflow: 'hidden',
          borderTopWidth: 1,
          borderWidth: 1,
          borderColor: checkin.enabled ? c.champagne : c.edge,
        },
        cardStyle,
      ]}
    >
      {/* Specular top-edge glint */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.glint,
          { backgroundColor: checkin.enabled ? c.champagne : c.ink },
          glintStyle,
        ]}
      />

      <NightChronoDial3D size={104} time={dialTime} active={checkin.enabled} />

      <View style={{ alignItems: 'center', gap: 4 }}>
        <Text
          style={[
            type.amount,
            type.numeric,
            {
              textAlign: 'center',
              color: checkin.enabled ? c.champagne : c.ink,
            },
          ]}
        >
          {formatCheckinTime(dialTime)}
        </Text>
        <Label small tone={checkin.enabled ? 'champagne' : 'secondary'}>
          {checkin.enabled ? checkin.nextFireLabel : 'Daily reminder off'}
        </Label>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${CHECKIN_NOTIFICATION_TITLE}: ${CHECKIN_NOTIFICATION_BODY}`}
        accessibilityHint="Opens Quick Entry"
        disabled={!onPreviewPress}
        onPress={() => {
          void Haptics.selectionAsync().catch(() => {});
          onPreviewPress?.();
        }}
        style={({ pressed }) => ({
          alignSelf: 'stretch',
          minHeight: 48,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? c.canvas : c.raised,
          borderWidth: 1,
          borderColor: pressed ? c.champagne : c.edge,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        })}
      >
        <Label>{CHECKIN_NOTIFICATION_BODY}</Label>
      </Pressable>
    </Animated.View>
  );
}

/** Hick's Law 3-choice beveled keycap row for picking the nightly check-in time (>=48dp targets). */
export function CheckinKeycapPresetGrid({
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
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {MINIMAL_PRESETS.map((preset) => {
        const selected = preset === value;
        return (
          <Pressable
            key={preset}
            accessibilityRole="button"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(preset)}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 48,
              paddingHorizontal: 8,
              paddingVertical: 10,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed || selected ? c.canvas : c.raised,
              borderRadius: 12,
              borderWidth: 1,
              borderTopWidth: 1.5,
              borderBottomWidth: pressed ? 1 : 3,
              borderColor: selected ? c.champagne : c.edge,
              transform: [{ scale: pressed ? 0.97 : 1 }, { translateY: pressed ? 1 : 0 }],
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
}

/** Spring-animated status confirmation strip for check-in schedule changes. */
export function CheckinSuccessBanner({ text, active }: { text: string; active: boolean }) {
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
    scale.value = 0.92;
    opacity.value = 0;
    scale.value = withSpring(1, { damping: 13, stiffness: 220 });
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
          gap: 8,
          backgroundColor: c.raised,
          borderRadius: radius.control,
          paddingHorizontal: 12,
          paddingVertical: 10,
          borderWidth: 1,
          borderColor: active ? c.champagne : c.edge,
        },
        animStyle,
      ]}
    >
      <Text style={{ color: active ? c.champagne : c.secondary, fontSize: 16, fontWeight: '700' }}>
        {active ? '✓' : '•'}
      </Text>
      <Label small tone={active ? 'champagne' : 'secondary'}>
        {text}
      </Label>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  glint: {
    position: 'absolute',
    top: 0,
    left: '15%',
    width: '50%',
    height: 2,
    opacity: 0.45,
  },
});
