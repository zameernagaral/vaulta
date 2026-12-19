import { useEffect } from 'react';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path, Polygon } from 'react-native-svg';
import { useColors } from '../theme/tokens';

// Front-face engravings for the beveled navigation tokens.
const engravings = {
  records: 'M16 9h13v14l-3-2-3 2-3-2-4 2z M19 13h7 M19 16h5',
  analysis: 'M22 9v7h7a7 7 0 1 1-7-7z M25 8v5h5a6 6 0 0 0-5-5z',
  budgets: 'M14 21a9 9 0 1 1 18 0z M23 18l4-5',
  manage: 'M15 11h16 M15 19h16 M20 8v6 M26 16v6',
};
export type TokenName = keyof typeof engravings;

// Project the front rim and its extruded side faces into the icon viewport.
const rim = [[-15, -10], [15, -10], [20, -5], [20, 5], [15, 10], [-15, 10], [-20, 5], [-20, -5]];
function project([x, y]: number[], depth: number) {
  return `${23 + x - depth * 0.3},${13 + y + depth}`;
}
const face = rim.map(point => project(point, 0)).join(' ');
const facets = rim.map((point, index) => {
  const next = rim[(index + 1) % rim.length];
  return [project(point, 0), project(next, 0), project(next, 5), project(point, 5)].join(' ');
});

export function TabToken({ name, active }: { name: TokenName; active: boolean }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const selection = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    selection.value = reduced ? Number(active) : withTiming(Number(active), { duration: 240 });
  }, [active, reduced, selection]);
  const motion = useAnimatedStyle(() => ({
    transform: [
      { perspective: 220 },
      { translateY: -2 * selection.value },
      { rotateY: `${-6 * (1 - selection.value)}deg` },
      { rotateX: `${14 * (1 - selection.value)}deg` },
      { scale: 0.92 + 0.08 * selection.value },
    ],
  }));
  return (
    <Animated.View accessible={false} style={motion}>
      <Svg width={45} height={32} viewBox="0 0 46 32" accessible={false}>
        {active && facets.map((points, index) => (
          <Polygon key={index} points={points}
            fill={index === 4 ? c.edge : c.champagne} />
        ))}
        {active && <Polygon points={face} fill={c.champagne} />}
        {active && <Path d="M5 9l4-4h24" stroke={c.metal} opacity={0.55} fill="none" />}
        <Path d={engravings[name]} fill="none" stroke={active ? c.metal : c.secondary}
          strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );
}
