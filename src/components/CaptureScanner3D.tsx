import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useColors } from '../theme/tokens';

export function CaptureScanner3D({ active, lastSavedId }: { active: boolean; lastSavedId?: string }) {
  const c = useColors();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const sweep = useSharedValue(0);
  const pop = useSharedValue(0);
  const previousSave = useRef(lastSavedId);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!active || !focused || !foreground || reduced) return;
    sweep.value = withTiming(1, { duration: 1150, easing: Easing.out(Easing.quad) });
    return () => {
      cancelAnimation(sweep);
      sweep.value = 0;
    };
  }, [active, focused, foreground, reduced, sweep]);

  useEffect(() => {
    const justSaved = !!lastSavedId && lastSavedId !== previousSave.current;
    previousSave.current = lastSavedId;
    if (!justSaved || !focused || !foreground || reduced) return;
    pop.value = withSequence(
      withTiming(1, { duration: 135, easing: Easing.out(Easing.cubic) }),
      withSpring(0, { damping: 12, stiffness: 200 }),
    );
    return () => {
      cancelAnimation(pop);
      pop.value = 0;
    };
  }, [focused, foreground, lastSavedId, pop, reduced]);

  const receiptMotion = useAnimatedStyle(() => ({
    transform: [
      { perspective: 420 },
      { translateY: -15 * pop.value },
      { scale: 1 + 0.13 * pop.value },
      { rotateY: '-12deg' },
      { rotateZ: '-14deg' },
    ],
  }));
  const radarMotion = useAnimatedStyle(() => ({
    opacity: interpolate(sweep.value, [0, 0.18, 0.72, 1], [0, 0.72, 0.3, 0]),
    transform: [{ scale: interpolate(sweep.value, [0, 1], [0.18, 1.05]) }],
  }));
  const brass = active ? c.champagne : c.edge;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.frame}
    >
      <View style={styles.scene}>
        <View style={[styles.base, styles.baseThickness, { backgroundColor: c.canvas, borderColor: c.edge }]} />
        <View style={[styles.base, styles.baseTop, { backgroundColor: c.raised, borderColor: c.edge }]}>
          <View style={[styles.radarRim, { borderColor: brass, backgroundColor: c.metal }]}>
            <View style={[styles.track, { borderColor: c.edge }]} />
            <View style={[styles.innerTrack, { borderColor: c.edge }]} />
            <View style={[styles.axisX, { backgroundColor: c.edge }]} />
            <View style={[styles.axisY, { backgroundColor: c.edge }]} />
            {active && <Animated.View style={[styles.ping, { borderColor: brass }, radarMotion]} />}
          </View>
          <View style={[styles.statusLight, { backgroundColor: brass }]} />
        </View>
        <Animated.View style={[styles.receipt, receiptMotion]}>
          <View style={[styles.receiptEdge, { backgroundColor: c.canvas, borderColor: c.edge }]} />
          <View style={[styles.receiptFace, { backgroundColor: c.metal, borderColor: brass }]}>
            <View style={[styles.receiptInset, { borderColor: c.edge }]}>
              <View style={[styles.receiptMark, { borderColor: brass }]}>
                <View style={[styles.markLine, { backgroundColor: brass }]} />
              </View>
              <View style={{ gap: 5 }}>
                <View style={[styles.engraving, { width: 32, backgroundColor: brass }]} />
                <View style={[styles.engraving, { width: 23, backgroundColor: c.edge }]} />
              </View>
              <View style={[styles.receiptPunch, { borderColor: c.edge }]} />
            </View>
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: 70, height: 58 },
  scene: {
    position: 'absolute', left: -37, top: -39, width: 144, height: 132,
    transform: [{ scale: 0.47 }],
  },
  base: {
    position: 'absolute', left: 10, top: 35, width: 122, height: 96, borderRadius: 27,
    borderWidth: 1, alignItems: 'center', justifyContent: 'center',
    transform: [{ perspective: 480 }, { rotateX: '54deg' }, { rotateZ: '-19deg' }],
  },
  baseThickness: { top: 43 },
  baseTop: { borderTopWidth: 2 },
  radarRim: { width: 75, height: 75, borderRadius: 38, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  track: { position: 'absolute', width: 54, height: 54, borderRadius: 27, borderWidth: 1 },
  innerTrack: { position: 'absolute', width: 32, height: 32, borderRadius: 16, borderWidth: 1 },
  axisX: { position: 'absolute', width: 61, height: 1 },
  axisY: { position: 'absolute', width: 1, height: 61 },
  ping: { position: 'absolute', width: 62, height: 62, borderRadius: 31, borderWidth: 2 },
  statusLight: { position: 'absolute', bottom: 9, right: 12, width: 6, height: 6, borderRadius: 3 },
  receipt: { position: 'absolute', left: 54, top: 6, width: 57, height: 75 },
  receiptEdge: { position: 'absolute', top: 4, left: 4, right: -4, bottom: 0, borderRadius: 10, borderWidth: 1 },
  receiptFace: { flex: 1, borderRadius: 10, borderWidth: 1, padding: 4 },
  receiptInset: { flex: 1, borderRadius: 6, borderWidth: 1, padding: 6, justifyContent: 'space-between' },
  receiptMark: { width: 18, height: 18, borderWidth: 1.5, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  markLine: { width: 8, height: 2, borderRadius: 1, transform: [{ rotate: '-35deg' }] },
  engraving: { height: 2, borderRadius: 1 },
  receiptPunch: { width: 5, height: 5, borderRadius: 3, borderWidth: 1, alignSelf: 'flex-end' },
});
