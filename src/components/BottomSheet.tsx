import { router, usePreventRemove } from 'expo-router';
import { type PropsWithChildren, type ReactNode, useEffect, useState } from 'react';
import {
  Alert,
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { radius, space, type, useColors } from '../theme/tokens';
import { ScreenShell } from './kit';

export function BottomSheet({
  title,
  children,
  footer,
  dirty = false,
  expanded = false,
}: PropsWithChildren<{ title: string; footer?: ReactNode; expanded?: boolean; dirty?: boolean }>) {
  const c = useColors();
  const { height, fontScale } = useWindowDimensions();
  const [full, setFull] = useState(expanded);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [discard, setDiscard] = useState(false);
  usePreventRemove(dirty && !discard, ({ repeat }) => {
    Alert.alert('Discard changes?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setDiscard(true);
          repeat();
        },
      },
    ]);
  });
  const reduced = useReducedMotion();
  const compact = height / fontScale < 500 || keyboardOpen;
  const available = useSharedValue(height);
  const fraction = useSharedValue(expanded ? 1 : 0.72);
  const dragStart = useSharedValue(0.72);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  function closeSheet() {
    Keyboard.dismiss();
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/records');
  }

  function settle(next: boolean) {
    'worklet';
    const target = next ? 1 : 0.72;
    fraction.value = reduced ? target : withTiming(target, { duration: 200 });
  }

  const handle = usePanGesture({
    enabled: !compact,
    activeOffsetY: [-6, 6],
    failOffsetX: [-12, 12],
    onActivate: () => {
      'worklet';
      cancelAnimation(fraction);
      dragStart.value = fraction.value;
    },
    onUpdate: ({ translationY }) => {
      'worklet';
      fraction.value = Math.min(1, Math.max(0.72, dragStart.value - translationY / available.value));
    },
    onDeactivate: ({ translationY, velocityY, canceled }) => {
      'worklet';
      let next = full;
      if (!canceled) {
        if (Math.abs(velocityY) > 400) next = velocityY < 0;
        else if (Math.abs(translationY) > 24) next = translationY < 0;
      }
      settle(next);
      if (next !== full) scheduleOnRN(setFull, next);
    },
  });
  const panel = useAnimatedStyle(() => ({
    height: compact ? '100%' : `${fraction.value * 100}%`,
  }));
  return (
    <ScreenShell sheet>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}
        onLayout={({ nativeEvent }) => { available.value = Math.max(1, nativeEvent.layout.height); }}>
        {!compact && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss sheet"
            onPress={closeSheet}
            style={{ flex: 1 }}
          />
        )}
        <Animated.View style={[{
          backgroundColor: c.raised,
          paddingHorizontal: space.gutter,
          paddingBottom: 12,
          borderTopWidth: 1,
          borderTopColor: c.edge,
          borderTopLeftRadius: radius.sheet,
          borderTopRightRadius: radius.sheet,
        }, panel]}>
          {!compact && (
            <GestureDetector gesture={handle}>
            <View collapsable={false} style={{ alignItems: 'center' }}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: full }}
                accessibilityLabel={full ? 'Collapse' : 'Expand'} onPress={() => { settle(!full); setFull(!full); }}
                style={{ width: 80, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ height: 4, width: 32, backgroundColor: c.edge, borderRadius: 2 }} />
              </Pressable>
            </View>
            </GestureDetector>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 }}>
            {compact ? <View style={{ flex: 1 }} /> : (
              <Text accessibilityRole="header" style={[type.title, { flex: 1, color: c.ink }]}>{title}</Text>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel="Close"
              onPress={closeSheet}
              style={({ pressed }) => ({
                minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center',
                opacity: pressed ? 0.7 : 1,
              })}>
              <Text style={[type.hint, { color: c.ink }]}>Close</Text>
            </Pressable>
          </View>
          <ScrollView style={{ flex: 1 }} keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16, paddingBottom: 16 }}>
            {compact && <Text accessibilityRole="header" style={[type.title, { color: c.ink }]}>{title}</Text>}
            {children}
          </ScrollView>
          {footer}
        </Animated.View>
      </View>
    </ScreenShell>
  );
}
