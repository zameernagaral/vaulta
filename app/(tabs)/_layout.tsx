import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { type, useColors } from '../../src/theme/tokens';

const tabs = [
  ['records', 'Records', 'receipt_long'],
  ['analysis', 'Analysis', 'donut_large'],
  ['budgets', 'Budgets', 'speed'],
  ['accounts', 'Accounts', 'account_balance_wallet'],
  ['categories', 'Categories', 'sell'],
] as const;

function TabBar({ state, insets, navigateToTab, emitter }: BottomTabBarProps) {
  const c = useColors();
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { width, fontScale } = useWindowDimensions();
  const viewport = width - insets.left - insets.right;
  const item = Math.max(viewport / tabs.length, 72 * fontScale, 48);
  useEffect(() => {
    ref.current?.scrollTo({
      x: Math.max(0, item * (state.index + 0.5) - viewport / 2),
      animated: false,
    });
  }, [item, state.index, viewport]);

  return (
    <View
      style={{
        backgroundColor: c.metal,
        paddingBottom: insets.bottom,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
      >
        {state.routes.map((route, i) => {
          const [, label, icon] = tabs[i];
          const active = state.index === i;
          const color = active ? c.champagne : c.secondary;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: active }}
              onPress={() => {
                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!active && !event.defaultPrevented) navigateToTab(route.key);
              }}
              style={{
                width: item,
                minHeight: 64,
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: 8,
                gap: 4,
              }}
            >
              <SymbolView name={{ android: icon }} size={24} tintColor={color} />
              <Text style={[type.tab, { color }]}>{label}</Text>
              <View
                style={{ width: 24, height: 2, backgroundColor: active ? color : 'transparent' }}
              />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export const unstable_settings = { anchor: 'records' };

export default function LedgerTabs() {
  return (
    <Tabs
      backBehavior="initialRoute"
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      {tabs.map(([name]) => (
        <Tabs.Screen key={name} name={name} />
      ))}
    </Tabs>
  );
}
