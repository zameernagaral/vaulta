import { useEffect, useRef, useState } from 'react';
import { router, useIsFocused } from 'expo-router';
import { Gyroscope } from 'expo-sensors';
import { AppState, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import Animated, {
  cancelAnimation,
  Easing,
  useSharedValue,
  useAnimatedStyle,
  useReducedMotion,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useLedger } from '../services/navigation';
import { isAccountProtected, withProtectedFlag } from '../services/spendable';
import type { Summary } from '../services/summary';
import { useColors } from '../theme/tokens';
import { SpendableVaultHero, VaultShield3D } from './SpendableVaultHero';
import { AppButton, AppCard, EmptyState } from './kit';
import { Label, Row, Amount, Choices, Problem, editor } from './ui';

const TYPE_LABELS: Record<string, string> = {
  bank: 'Bank',
  cash: 'Cash',
  wallet: 'Wallet',
  emergency: 'Emergency',
  investment: 'Investment',
};

function Card({
  index,
  item,
  x,
  y,
  onToggleShield,
}: {
  index: number;
  item: Summary['accounts'][number];
  x: SharedValue<number>;
  y: SharedValue<number>;
  onToggleShield: (item: Summary['accounts'][number]) => void;
}) {
  const c = useColors(),
    a = item.data;
  const reduced = useReducedMotion();
  const shielded = isAccountProtected(a);
  const showShield = shielded && !a.isArchived;

  const enter = useSharedValue(reduced ? 1 : 0);
  const slide = useSharedValue(reduced ? 0 : 14);
  const pulse = useSharedValue(1);
  const sheen = useSharedValue(0);
  const prevShielded = useRef(shielded);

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

  useEffect(() => {
    if (prevShielded.current !== shielded) {
      prevShielded.current = shielded;
      if (!reduced) {
        pulse.value = withSequence(
          withTiming(0.97, { duration: 80 }),
          withSpring(1, { damping: 12, stiffness: 240 }),
        );
        sheen.value = 0;
        sheen.value = withTiming(1, { duration: 480, easing: Easing.inOut(Easing.quad) });
      }
    }
    return () => {
      cancelAnimation(pulse);
      cancelAnimation(sheen);
    };
  }, [pulse, reduced, sheen, shielded]);

  const cardWrapStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateY: slide.value }, { scale: pulse.value }],
  }));

  const frame = useAnimatedStyle(() => ({
    transform: [{ perspective: 800 }, { rotateX: x.value + 'deg' }, { rotateY: y.value + 'deg' }],
  }));
  const glint = useAnimatedStyle(() => ({ transform: [{ translateX: y.value * 20 }] }));
  const sheenStyle = useAnimatedStyle(() => ({
    opacity: sheen.value > 0 && sheen.value < 1 ? 0.35 : 0,
    transform: [{ translateX: -120 + sheen.value * 360 }, { rotateZ: '20deg' }],
  }));

  return (
    <Animated.View style={[{ padding: 20, gap: 14 }, cardWrapStyle]}>
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            inset: 0,
            overflow: 'hidden',
            borderRadius: 20,
            backgroundColor: c.metal,
            borderWidth: 1,
            borderColor: showShield ? c.champagne : c.edge,
          },
          frame,
        ]}
      >
        <Animated.View
          style={[
            {
              height: 1.5,
              width: '44%',
              alignSelf: 'center',
              backgroundColor: showShield ? c.champagne : c.ink,
            },
            glint,
          ]}
        />
        {!reduced && (
          <Animated.View
            style={[
              {
                position: 'absolute',
                top: -30,
                width: 28,
                height: 240,
                backgroundColor: c.champagne,
              },
              sheenStyle,
            ]}
          />
        )}
        <View
          style={{
            position: 'absolute',
            right: -22,
            top: 0,
            transform: [{ rotate: ((a.sortOrder * 23) % 130) - 65 + 'deg' }],
          }}
        >
          {Array.from({ length: 18 }, (_, i) => (
            <View
              key={i}
              style={{
                width: 190,
                height: 1,
                marginTop: 5,
                backgroundColor: c.edge,
                opacity: 0.14,
              }}
            />
          ))}
        </View>
      </Animated.View>
      <Row>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <SymbolView name={{ android: 'account_balance_wallet' }} tintColor={c.secondary} />
          <Label small>{a.isArchived ? 'Archived' : TYPE_LABELS[a.type] ?? a.type}</Label>
        </View>
        {showShield && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <VaultShield3D size={22} active animate={false} />
            <Label small tone="champagne">
              Protected
            </Label>
          </View>
        )}
      </Row>
      <View style={{ gap: 4 }}>
        <Label heading>{a.name}</Label>
        <Amount hero value={a.balance} />
        {!a.isArchived && (
          <Label small>
            {shielded ? 'Excluded from spendable cash' : 'Included in spendable cash'}
          </Label>
        )}
      </View>
      <Row>
        <AppButton label="Edit" onPress={() => editor('accounts', item.id)} />
        {!a.isArchived && (
          <>
            <AppButton
              label={shielded ? 'Protected' : 'Protect'}
              hintLabel={
                shielded
                  ? `Remove shield from ${a.name}`
                  : `Protect ${a.name} from spendable cash`
              }
              onPress={() => onToggleShield(item)}
            />
            <AppButton
              label="Transfer"
              onPress={() => router.push({ pathname: '/quick-add', params: { from: item.id } })}
            />
          </>
        )}
      </Row>
    </Animated.View>
  );
}
export function Wallet({ s }: { s: Summary }) {
  const c = useColors();
  const ledger = useLedger();
  const [filter, setFilter] = useState<'all' | 'spendable' | 'protected'>('all');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const focused = useIsFocused(),
    reduce = useReducedMotion(),
    x = useSharedValue(0),
    y = useSharedValue(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!focused || reduce) return;
    let live = true,
      sub: ReturnType<typeof Gyroscope.addListener> | undefined;
    const stop = () => {
      sub?.remove();
      sub = undefined;
      x.value = 0;
      y.value = 0;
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
        const tilt = (v: number) =>
          withSpring(Math.min(4, Math.max(-4, v * 5)), { overshootClamping: true });
        sub = Gyroscope.addListener((event) => {
          x.value = tilt(event.x);
          y.value = tilt(event.y);
        });
      } catch {
        stop();
      }
    }
    void start();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void start();
      else stop();
    });
    return () => {
      live = false;
      listener.remove();
      stop();
    };
  }, [focused, reduce, x, y]);

  function toggleShield(item: Summary['accounts'][number]) {
    setError('');
    if (timerRef.current) clearTimeout(timerRef.current);
    try {
      const next = !isAccountProtected(item.data);
      ledger.save('accounts', withProtectedFlag(item.data, next), item.id);
      setFeedback(
        next
          ? `${item.data.name} shielded · Excluded from spendable cash`
          : `${item.data.name} unshielded · Included in spendable cash`,
      );
      timerRef.current = setTimeout(() => setFeedback(''), 2400);
    } catch {
      setFeedback('');
      setError('Could not update account shield. Try again.');
    }
  }

  const visible =
    filter === 'all'
      ? s.accounts
      : s.accounts.filter(
          (item) =>
            !item.data.isArchived &&
            (filter === 'protected'
              ? isAccountProtected(item.data)
              : !isAccountProtected(item.data)),
        );

  return (
    <>
      <SpendableVaultHero
        spendableBalancePaise={s.spendable.spendableBalancePaise}
        protectedBalancePaise={s.spendable.protectedBalancePaise}
        netWorthPaise={s.spendable.netWorthPaise}
        spendableCount={s.spendable.spendableCount}
        protectedCount={s.spendable.protectedCount}
        expense={s.expense}
        income={s.income}
        tiltX={x}
        tiltY={y}
      />
      <Choices
        items={[
          ['all', `All (${s.accounts.length})`],
          ['spendable', `Spendable (${s.spendable.spendableCount})`],
          ['protected', `Protected (${s.spendable.protectedCount})`],
        ]}
        value={filter}
        onChange={(v) => setFilter(v as 'all' | 'spendable' | 'protected')}
      />
      {!!feedback && (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={{
            borderRadius: 12,
            padding: 12,
            backgroundColor: c.raised,
            borderWidth: 1,
            borderColor: c.champagne,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <VaultShield3D size={22} active={feedback.includes('shielded ·')} animate={false} />
          <Label small tone="champagne">
            {feedback}
          </Label>
        </View>
      )}
      <Problem text={error} />
      <AppButton label="Add account" onPress={() => editor('accounts')} />
      {visible.length === 0 ? (
        <EmptyState
          title={
            filter === 'protected'
              ? 'No protected accounts'
              : filter === 'spendable'
                ? 'No spendable accounts'
                : 'No accounts'
          }
          message={
            filter === 'protected'
              ? 'Shield an emergency fund or investment card to keep it out of spendable cash.'
              : filter === 'spendable'
                ? 'Unshield an account or add a new spendable wallet.'
                : 'Add an account to start tracking balances.'
          }
          action={filter !== 'all' ? { label: 'View all', onPress: () => setFilter('all') } : undefined}
        />
      ) : (
        visible.map((item, index) => (
          <Card key={item.id} index={index} item={item} x={x} y={y} onToggleShield={toggleShield} />
        ))
      )}
    </>
  );
}
