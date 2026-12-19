import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import * as Haptics from 'expo-haptics';
import { useReducedMotion } from 'react-native-reanimated';
import { TabToken } from '../../src/components/TabToken';
import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { type, useColors } from '../../src/theme/tokens';

const tabs = [
  ['records', 'Records'],
  ['analysis', 'Analysis'],
  ['budgets', 'Budgets'],
  ['manage', 'Manage'],
] as const;

function TabBar({ state, insets, navigateToTab, emitter }: BottomTabBarProps) {
  const c = useColors();
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { width, fontScale } = useWindowDimensions();
  const reduced = useReducedMotion();
  const viewport = width - insets.left - insets.right - 16;
  const item = Math.max(viewport / tabs.length, 64 * fontScale, 48);
  const current = state.routes[state.index].name;
  const section = current === 'accounts' || current === 'categories' ? 'manage' : current;
  const selectedIndex = tabs.findIndex(([name]) => name === section);
  useEffect(() => {
    if (item * tabs.length <= viewport) return;
    ref.current?.scrollTo({
      x: Math.max(0, item * (selectedIndex + 0.5) - viewport / 2),
      animated: !reduced,
    });
  }, [item, reduced, selectedIndex, viewport]);

  return (
    <View
      style={{
        backgroundColor: c.metal,
        borderTopWidth: 1,
        borderTopColor: c.raised,
        paddingBottom: insets.bottom,
        paddingLeft: 8 + insets.left,
        paddingRight: 8 + insets.right,
      }}
    >
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
      >
        {tabs.map(([name, label]) => {
          const route = state.routes.find(candidate => candidate.name === name);
          if (!route) return null;
          const active = section === name;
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
                if (current !== name && !event.defaultPrevented) {
                  void Haptics.selectionAsync().catch(() => {});
                  navigateToTab(route.key);
                }
              }}
              style={({ pressed }) => ({
                opacity: pressed ? 0.75 : 1,
                width: item,
                minHeight: 56,
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: 8,
                gap: 2,
              })}
            >
              <TabToken name={name} active={active} />
              <Text style={[type.tab, { color }]}>{label}</Text>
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
      <Tabs.Screen name="accounts" />
      <Tabs.Screen name="categories" />
    </Tabs>
  );
}
