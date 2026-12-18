import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { localDate, type Iou } from '../services/model';
import { money } from '../services/summary';
import { radius, space, type, useColors } from '../theme/tokens';
import { AppButton } from './kit';
import { Amount, Choices, Label, Row } from './ui';

type Props = {
  index: number;
  item: Iou;
  categoryName: string;
  originAccountName: string;
  settledAccountName?: string;
  activeAccounts?: readonly (readonly [string, string])[];
  selectedAccount?: string;
  disabled?: boolean;
  onSelectAccount?: (accountId: string) => void;
  onSettle?: () => void;
  onDelete?: () => void;
};

/** Tactile Brushed Gold ticket card for an individual pending or settled IOU. */
export function IouTicketCard({
  index,
  item,
  categoryName,
  originAccountName,
  settledAccountName,
  activeAccounts = [],
  selectedAccount = '',
  disabled = false,
  onSelectAccount,
  onSettle,
  onDelete,
}: Props) {
  const c = useColors();
  const reduced = useReducedMotion();
  const enter = useSharedValue(reduced ? 1 : 0);
  const slide = useSharedValue(reduced ? 0 : 14);

  useEffect(() => {
    if (reduced) {
      enter.value = 1;
      slide.value = 0;
      return;
    }
    const delay = Math.min(index, 5) * 45;
    enter.value = withDelay(delay, withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) }));
    slide.value = withDelay(delay, withSpring(0, { damping: 16, stiffness: 220 }));
    return () => {
      cancelAnimation(enter);
      cancelAnimation(slide);
    };
  }, [enter, index, reduced, slide]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateY: slide.value }],
  }));

  const isPending = item.status === 'pending';
  const initial = (item.person.trim()[0] ?? '?').toUpperCase();
  const owedRatio = Math.min(1, Math.max(0.08, item.owedPaise / item.totalPaise));
  const summaryLine = [
    item.note || categoryName,
    `Paid ${money(item.totalPaise)} (yours ${money(item.mySharePaise)})`,
    originAccountName,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Animated.View
      style={[
        styles.card,
        {
          backgroundColor: c.metal,
          borderColor: isPending ? c.edge : c.raised,
        },
        cardStyle,
      ]}
    >
      <View
        pointerEvents="none"
        style={[
          styles.glint,
          { backgroundColor: isPending ? c.champagne : c.edge, opacity: isPending ? 0.55 : 0.25 },
        ]}
      />
      <Row>
        <View style={styles.identity}>
          <View
            style={[
              styles.avatar,
              {
                backgroundColor: isPending ? c.champagne : c.raised,
                borderColor: isPending ? '#FFF2BE' : c.edge,
              },
            ]}
          >
            <Text
              style={[
                type.body,
                { fontWeight: '700', color: isPending ? c.canvas : c.secondary },
              ]}
            >
              {isPending ? initial : '✓'}
            </Text>
          </View>
          <View style={styles.titleCol}>
            <Label heading>{item.person}</Label>
            <Label small>{item.note || categoryName}</Label>
          </View>
        </View>
        {isPending ? (
          <Label tone="champagne">{money(item.owedPaise)}</Label>
        ) : (
          <Amount value={item.owedPaise} />
        )}
      </Row>

      <View style={{ gap: 6 }}>
        <View style={[styles.ratioTrack, { backgroundColor: c.canvas }]}>
          <View
            style={[
              styles.ratioFill,
              {
                width: `${Math.round(owedRatio * 100)}%`,
                backgroundColor: isPending ? c.champagne : c.secondary,
              },
            ]}
          />
        </View>
        <Label small>{summaryLine}</Label>
      </View>

      {isPending ? (
        <>
          <Label small>Credit to</Label>
          <Choices
            items={activeAccounts}
            value={selectedAccount}
            onChange={(v) => onSelectAccount?.(v)}
          />
          <Row>
            <AppButton
              silent
              label="✓ Settled"
              disabled={disabled}
              onPress={() => onSettle?.()}
            />
            <AppButton label="Delete" disabled={disabled} onPress={() => onDelete?.()} />
          </Row>
        </>
      ) : (
        <Label small>
          {[
            settledAccountName ? `Settled to ${settledAccountName}` : 'Settled',
            item.settledAt ? localDate(new Date(item.settledAt)) : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </Label>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    padding: space.gutter,
    gap: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  glint: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    width: '44%',
    height: 1.5,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCol: {
    flex: 1,
    gap: 2,
  },
  ratioTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  ratioFill: {
    height: '100%',
    borderRadius: 2,
  },
});
