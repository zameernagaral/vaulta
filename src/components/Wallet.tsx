import { useEffect } from 'react';
import { router, useIsFocused } from 'expo-router';
import { Gyroscope } from 'expo-sensors';
import { AppState, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useReducedMotion,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import type { Summary } from '../services/summary';
import { useColors } from '../theme/tokens';
import { AppButton } from './kit';
import { Label, Row, Amount, Totals, editor } from './ui';

function Card({
  item,
  x,
  y,
}: {
  item: Summary['accounts'][number];
  x: SharedValue<number>;
  y: SharedValue<number>;
}) {
  const c = useColors(),
    a = item.data;
  const frame = useAnimatedStyle(() => ({
    transform: [{ perspective: 800 }, { rotateX: x.value + 'deg' }, { rotateY: y.value + 'deg' }],
  }));
  const glint = useAnimatedStyle(() => ({ transform: [{ translateX: y.value * 20 }] }));
  return (
    <View style={{ padding: 20, gap: 16 }}>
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
            borderColor: c.edge,
          },
          frame,
        ]}
      >
        <Animated.View
          style={[{ height: 1, width: '42%', alignSelf: 'center', backgroundColor: c.ink }, glint]}
        />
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
        <SymbolView name={{ android: 'account_balance_wallet' }} tintColor={c.secondary} />
        <Label small>{a.isArchived ? 'Archived' : a.type.toUpperCase()}</Label>
      </Row>
      <Label heading>{a.name}</Label>
      <Amount hero value={a.balance} />
      <Row>
        <AppButton label="Edit" onPress={() => editor('accounts', item.id)} />
        {!a.isArchived && (
          <AppButton
            label="Transfer"
            onPress={() => router.push({ pathname: '/quick-add', params: { from: item.id } })}
          />
        )}
      </Row>
    </View>
  );
}
export function Wallet({ s }: { s: Summary }) {
  const focused = useIsFocused(),
    reduce = useReducedMotion(),
    x = useSharedValue(0),
    y = useSharedValue(0);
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
  return (
    <>
      <Totals
        label="All active accounts"
        total={s.active.reduce((n, a) => n + a.data.balance, 0)}
        expense={s.expense}
        income={s.income}
      />
      <AppButton label="Add account" onPress={() => editor('accounts')} />
      {s.accounts.map((item) => (
        <Card key={item.id} item={item} x={x} y={y} />
      ))}
    </>
  );
}
