import { type ReactNode, useEffect } from 'react';
import { Pressable, View, Text, ScrollView, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { router } from 'expo-router';
import { type, useColors, type palettes } from '../theme/tokens';
import { money } from '../services/summary';
import { displayMoney, useDiscreet } from '../services/discreet';
import { AppCard } from './kit';

export function Label({
  children,
  small,
  heading,
  tone,
}: {
  children: ReactNode;
  small?: boolean;
  heading?: boolean;
  tone?: keyof typeof palettes.dark;
}) {
  const c = useColors();
  return (
    <Text
      accessibilityRole={heading ? 'header' : undefined}
      style={[
        heading ? type.section : small ? type.hint : type.body,
        { color: c[tone ?? (small ? 'secondary' : 'ink')], flexShrink: 1 },
      ]}
    >
      {children}
    </Text>
  );
}
export function Amount({
  value,
  hero = false,
  align = 'right',
}: {
  value: number;
  hero?: boolean;
  align?: 'left' | 'center' | 'right';
}) {
  const discreet = useDiscreet();
  const formatted = displayMoney(value, discreet);
  return (
    <Text
      accessibilityLabel={discreet ? 'Amount hidden' : formatted}
      style={[
        hero ? type.amount : type.body,
        type.numeric,
        { color: useColors().ink, flexShrink: 1, textAlign: align },
      ]}
    >
      {formatted.replaceAll(',', ',\u200b')}
    </Text>
  );
}
export function Row({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 8,
      }}
    >
      {children}
    </View>
  );
}
export function Choices({
  items,
  value,
  onChange,
  wrap = false,
}: {
  items: readonly (readonly [string, string])[];
  value: string;
  onChange: (id: string) => void;
  wrap?: boolean;
}) {
  const c = useColors();
  const buttons = items.map(([id, label]) => (
    <Pressable
      key={id}
      accessibilityRole="button"
      accessibilityState={{ selected: id === value }}
      onPress={() => onChange(id)}
      style={({ pressed }) => ({
        minHeight: 48,
        minWidth: 48,
        paddingHorizontal: 12,
        paddingVertical: 8,
        justifyContent: 'center',
        backgroundColor: pressed || id === value ? c.canvas : c.metal,
        borderWidth: 1,
        borderColor: id === value ? c.champagne : c.edge,
        borderRadius: 12,
        maxWidth: wrap ? '100%' : 280,
      })}
    >
      <Label tone={id === value ? 'champagne' : 'ink'}>{label}</Label>
    </Pressable>
  ));
  return wrap ? (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{buttons}</View>
  ) : (
    <ScrollView
      horizontal
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8 }}
    >
      {buttons}
    </ScrollView>
  );
}
export function Skeleton() {
  const c = useColors();
  return (
    <View accessible accessibilityLabel="Loading ledger" style={{ gap: 16, paddingVertical: 16 }}>
      {[136, 72, 72].map((height, i) => (
        <View
          key={i}
          style={{ height, borderRadius: 16, padding: 16, backgroundColor: c.metal, gap: 12 }}
        >
          <View style={{ width: '40%', height: 14, backgroundColor: c.raised, borderRadius: 8 }} />
          <View style={{ width: '73%', height: 14, backgroundColor: c.raised, borderRadius: 8 }} />
        </View>
      ))}
    </View>
  );
}
export function Totals({
  income,
  expense,
  total,
  label = 'Total',
}: {
  income: number;
  expense: number;
  total: number;
  label?: string;
}) {
  const { width, fontScale } = useWindowDimensions();
  return (
    <AppCard>
      <Label small>{label}</Label>
      <Amount hero value={total} />
      <View style={{ gap: 12, flexDirection: width / fontScale < 340 ? 'column' : 'row' }}>
        {(
          [
            ['Expense', expense],
            ['Income', income],
          ] as const
        ).map(([name, value]) => (
          <View
            key={name}
            style={{ flexGrow: 1, flexBasis: width / fontScale < 340 ? 'auto' : 0, gap: 4 }}
          >
            <Label small>{name}</Label>
            <Amount value={value} />
          </View>
        ))}
      </View>
    </AppCard>
  );
}
export function Progress({
  value,
  cap,
  jar = false,
}: {
  value: number;
  cap: number;
  jar?: boolean;
}) {
  const c = useColors(),
    reduced = useReducedMotion(),
    ratio = cap > 0 ? Math.max(0, value / cap) : 0;
  const progress = useSharedValue(reduced ? Math.min(1, ratio) : 0);
  useEffect(() => {
    const target = Math.min(1, ratio);
    progress.value = reduced ? target : withTiming(target, { duration: 350 });
  }, [progress, ratio, reduced]);
  const style = useAnimatedStyle(() =>
    jar
      ? { height: (progress.value * 100 + '%') as `${number}%` }
      : { width: (progress.value * 100 + '%') as `${number}%` },
  );
  const color = jar ? c.secondary : ratio >= 1 ? c.coral : ratio >= 0.8 ? c.amber : c.secondary;
  return (
    <>
      <View
        style={{
          borderColor: c.edge,
          borderWidth: 1,
          overflow: 'hidden',
          height: jar ? 72 : 12,
          width: jar ? 60 : '100%',
          borderRadius: jar ? 16 : 6,
          justifyContent: 'flex-end',
          backgroundColor: c.canvas,
        }}
      >
        <Animated.View
          style={[{ backgroundColor: color }, jar ? { width: '100%' } : { height: '100%' }, style]}
        />
      </View>
      <Label small tone={jar ? 'ink' : ratio >= 1 ? 'coral' : ratio >= 0.8 ? 'amber' : 'secondary'}>
        {Math.floor(100 * ratio)}%{' '}
        {jar
          ? ratio >= 1
            ? '· Goal met'
            : 'saved'
          : ratio >= 1
            ? '· Limit reached'
            : ratio >= 0.8
              ? '· Near limit'
              : 'spent'}
      </Label>
    </>
  );
}
export function editor(kind: string, id = '', target = '') {
  router.push({ pathname: '/editor', params: { kind, id, target } });
}
export function Problem({ text }: { text: string }) {
  const c = useColors();
  return text ? (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={[type.body, { color: c.coral }]}
    >
      {text}
    </Text>
  ) : null;
}
