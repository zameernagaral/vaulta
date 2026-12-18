import { useContext } from 'react';
import { AccessContext } from '../services/navigation';
import { StyleSheet, useColorScheme } from 'react-native';

export const palettes = {
  dark: {
    canvas: '#0B0E14',
    metal: '#171C25',
    raised: '#232A35',
    ink: '#F7F8FA',
    secondary: '#BBC3CF',
    edge: '#8491A2',
    champagne: '#E8C574',
    amber: '#FFC56A',
    coral: '#FF958C',
  },
  light: {
    canvas: '#FAF8F2',
    metal: '#FFFFFF',
    raised: '#EEECE5',
    ink: '#181B21',
    secondary: '#505865',
    edge: '#68707B',
    champagne: '#765510',
    amber: '#844800',
    coral: '#AB302A',
  },
};
export function useColors() {
  const system = useColorScheme();
  const theme = useContext(AccessContext)?.theme;
  if (theme === 'light' || theme === 'dark') return palettes[theme];
  return palettes[system === 'light' ? 'light' : 'dark'];
}
export const space = { gap: 8, gutter: 16, section: 24 };
export const radius = { control: 8, card: 16, sheet: 24 };
export const type = StyleSheet.create({
  amount: { fontSize: 32, lineHeight: 40, fontWeight: '700' },
  title: { fontSize: 24, lineHeight: 32, fontWeight: '700' },
  section: { fontSize: 20, lineHeight: 28, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 24 },
  hint: { fontSize: 14, lineHeight: 20 },
  tab: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
  numeric: { fontFamily: 'monospace', fontVariant: ['tabular-nums'], textAlign: 'right' },
});
