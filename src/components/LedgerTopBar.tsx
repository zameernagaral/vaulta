import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { shift } from '../services/summary';
import { toggleDiscreet, useDiscreet } from '../services/discreet';
import { type, useColors } from '../theme/tokens';
import { AppButton } from './kit';

type MonthControl = { period: string; previous: () => void; next: () => void };

const fullMonth = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' });
const shortMonth = new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric' });

function monthLabel(period: string, short = false) {
  return (short ? shortMonth : fullMonth).format(new Date(period + '-01T12:00:00'));
}

export function LedgerTopBar({ title, month, onSearch, onBack }: {
  title: string;
  month?: MonthControl;
  onSearch?: () => void;
  onBack?: () => void;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  const discreet = useDiscreet();
  const { width, fontScale } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  const stacked = width / fontScale < 320;
  return (
    <View style={[styles.bar, { borderColor: c.raised }]}>
      <View style={[styles.heading, stacked && styles.wrap]}>
        {onBack && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={onBack}
            style={({ pressed }) => [styles.action, { opacity: pressed ? 0.65 : 1 }]}
          >
            <SymbolView
              name={{ ios: 'chevron.left', android: 'arrow_back' }}
              size={21}
              tintColor={c.ink}
            />
          </Pressable>
        )}
        <Text accessibilityRole="header" style={[type.title, { color: c.ink }, stacked ? styles.full : styles.fill]}>{title}</Text>
        {month && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Change month, ${monthLabel(month.period)}`}
            accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)}
            style={({ pressed }) => [styles.action, { opacity: pressed ? 0.65 : 1 }]}>
            <Text style={[type.hint, { color: c.ink }]}>{monthLabel(month.period, true)}</Text>
            <SymbolView name={expanded ? { ios: 'chevron.up', android: 'expand_less' } : { ios: 'chevron.down', android: 'expand_more' }}
              size={16} tintColor={c.secondary} />
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={discreet ? 'Show balances' : 'Hide balances'}
          accessibilityState={{ selected: discreet }}
          onPress={() => toggleDiscreet()}
          style={({ pressed }) => [styles.action, { opacity: pressed ? 0.65 : 1 }]}
        >
          <SymbolView
            name={
              discreet
                ? { ios: 'eye.slash', android: 'visibility_off' }
                : { ios: 'eye', android: 'visibility' }
            }
            size={20}
            tintColor={discreet ? c.champagne : c.secondary}
          />
        </Pressable>
        {onSearch && <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={onSearch}
          style={({ pressed }) => [styles.action, { opacity: pressed ? 0.65 : 1 }]}>
          <SymbolView name={{ ios: 'magnifyingglass', android: 'search' }} size={21} tintColor={c.ink} />
        </Pressable>}
      </View>
      {expanded && month && (
        <Animated.View entering={reduced ? undefined : FadeIn.duration(150)} style={styles.choices}>
          <AppButton label={`‹  ${monthLabel(shift(month.period, -1), true)}`} hintLabel="Previous month" onPress={month.previous} />
          <AppButton label={`${monthLabel(shift(month.period, 1), true)}  ›`} hintLabel="Next month" onPress={month.next} />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 4 },
  heading: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 6 },
  wrap: { flexWrap: 'wrap' },
  full: { width: '100%' },
  fill: { flex: 1 },
  action: { minHeight: 48, minWidth: 48, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, paddingBottom: 6 },
});
