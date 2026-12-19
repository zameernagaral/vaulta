import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { CardEmvChip3D } from './AccountModels3D';
import { ShortcutGlyph3D } from './AppShortcuts3D';
import type { Entry } from '../services/model';

export const QuickEntryWallet = memo(function QuickEntryWallet({ kind }: { kind: Entry['type'] }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.scene}>
      <View style={styles.shadow} />
      <View style={styles.card}><CardEmvChip3D shielded /></View>
      <View style={styles.pocket}><View style={styles.seam} /></View>
      <View style={styles.coin}><ShortcutGlyph3D type={kind} size={38} /></View>
    </View>
  );
});

const styles = StyleSheet.create({
  scene: { width: 98, height: 66 },
  shadow: { position: 'absolute', bottom: 1, left: 12, right: 6, height: 9, borderRadius: 20, backgroundColor: '#00000026' },
  card: { position: 'absolute', left: 14, top: 7, width: 65, height: 39, padding: 4, borderRadius: 7, borderWidth: 1, borderColor: '#E6D5AF', backgroundColor: '#987B4B', transform: [{ rotate: '-12deg' }] },
  pocket: { position: 'absolute', left: 7, top: 27, width: 77, height: 32, borderRadius: 8, borderWidth: 1, borderBottomWidth: 4, borderColor: '#505C70', borderBottomColor: '#10151E', backgroundColor: '#293241', transform: [{ rotate: '-5deg' }] },
  seam: { margin: 5, height: 1, backgroundColor: '#798597' },
  coin: { position: 'absolute', right: 0, bottom: 4 },
});
