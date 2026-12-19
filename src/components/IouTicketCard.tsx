import { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { localDate, type Iou } from '../services/model';
import { money } from '../services/summary';
import { radius, space, type as typography, useColors } from '../theme/tokens';
import { IouAvatarCoin3D } from './IouModels3D';
import { Amount, Choices } from './ui';

type Props = {
  id: string;
  item: Iou;
  categoryName: string;
  originAccountName: string;
  settledAccountName?: string;
  activeAccounts?: readonly (readonly [string, string])[];
  selectedAccount?: string;
  disabled?: boolean;
  onSelectAccount?: (id: string, accountId: string) => void;
  onSettle?: (id: string, owedPaise: number, originAccountId: string) => void;
  onRemind?: (person: string, owedPaise: number, reason: string) => void;
  onDelete?: (id: string, person: string, owedPaise: number) => void;
};

/**
 * Minimalist Hick's Law IOU Row (zero per-row animation overhead for locked 60/120fps):
 * - Default view shows only: 3D Coin Avatar, Person + 1-line detail, Amount, and 1-tap `✓ Settled`.
 * - Tapping the row smoothly discloses secondary options (Credit account, Remind, Delete).
 */
export const IouTicketCard = memo(function IouTicketCard({
  id,
  item,
  categoryName,
  originAccountName,
  settledAccountName,
  activeAccounts = [],
  selectedAccount = '',
  disabled = false,
  onSelectAccount,
  onSettle,
  onRemind,
  onDelete,
}: Props) {
  const c = useColors();
  const [expanded, setExpanded] = useState(false);
  const [pickingAccount, setPickingAccount] = useState(false);

  const isPending = item.status === 'pending';
  const initial = (item.person.trim()[0] ?? '?').toUpperCase();
  const selectedAccountName =
    activeAccounts.find(([accId]) => accId === selectedAccount)?.[1] ?? originAccountName;

  const detailLine = [
    item.note || categoryName,
    `Paid ${money(item.totalPaise)} (yours ${money(item.mySharePaise)})`,
    originAccountName,
  ]
    .filter(Boolean)
    .join(' · ');

  const settledLine = [
    settledAccountName ? `Settled to ${settledAccountName}` : 'Settled',
    item.settledAt ? localDate(new Date(item.settledAt)) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: c.metal,
          borderColor: expanded && isPending ? c.champagne : isPending ? c.edge : c.raised,
        },
      ]}
    >
      {/* Clean single-scan primary row */}
      <View style={styles.mainRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            isPending
              ? `${item.person}, ${money(item.owedPaise)}. Tap for options.`
              : `${item.person}, ${money(item.owedPaise)}, ${settledLine}`
          }
          accessibilityState={{ expanded: isPending ? expanded : undefined }}
          disabled={!isPending}
          onPress={() => {
            void Haptics.selectionAsync().catch(() => {});
            setExpanded((prev) => {
              if (prev) setPickingAccount(false);
              return !prev;
            });
          }}
          style={styles.identityTouch}
        >
          <IouAvatarCoin3D initial={initial} settled={!isPending} size={40} />
          <View style={styles.textCol}>
            <View style={styles.topLine}>
              <Text
                numberOfLines={1}
                style={[typography.body, { color: c.ink, fontWeight: '700', flexShrink: 1 }]}
              >
                {item.person}
              </Text>
              {isPending ? (
                <Text
                  style={[
                    typography.body,
                    typography.numeric,
                    { color: c.champagne, fontWeight: '700' },
                  ]}
                >
                  {money(item.owedPaise)}
                </Text>
              ) : (
                <Amount value={item.owedPaise} />
              )}
            </View>
            <Text numberOfLines={expanded ? 3 : 1} style={[typography.hint, { color: c.secondary }]}>
              {isPending ? detailLine : settledLine}
            </Text>
          </View>
        </Pressable>

        {isPending ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Settle ${item.person} ${money(item.owedPaise)}`}
            disabled={disabled}
            accessibilityState={{ disabled }}
            onPress={() => onSettle?.(id, item.owedPaise, item.accountId)}
            style={({ pressed }) => [
              styles.settlePill,
              {
                backgroundColor: disabled ? c.raised : c.champagne,
                transform: [{ scale: pressed ? 0.95 : 1 }],
              },
            ]}
          >
            <Text
              style={[
                typography.hint,
                { color: disabled ? c.secondary : c.canvas, fontWeight: '700' },
              ]}
            >
              ✓ Settled
            </Text>
          </Pressable>
        ) : (
          onDelete && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete IOU for ${item.person}`}
              disabled={disabled}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                onDelete(id, item.person, item.owedPaise);
              }}
              style={({ pressed }) => [styles.quietAction, { opacity: pressed ? 0.65 : 1 }]}
            >
              <Text style={[typography.hint, { color: c.coral, fontWeight: '600' }]}>Delete</Text>
            </Pressable>
          )
        )}
      </View>

      {/* Progressive disclosure tray (only shown when user taps a pending row) */}
      {isPending && expanded && (
        <View style={[styles.tray, { borderTopColor: c.edge }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Credit to ${selectedAccountName}. Tap to change account.`}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              setPickingAccount((prev) => !prev);
            }}
            style={styles.trayAccountRow}
          >
            <Text style={[typography.hint, { color: c.secondary }]}>
              Credit to <Text style={{ color: c.ink, fontWeight: '600' }}>{selectedAccountName}</Text>
            </Text>
            {activeAccounts.length > 1 && (
              <Text style={[typography.hint, { color: c.champagne, fontWeight: '600' }]}>
                {pickingAccount ? 'Done' : 'Change'}
              </Text>
            )}
          </Pressable>

          {pickingAccount && activeAccounts.length > 1 && (
            <Choices
              items={activeAccounts}
              value={selectedAccount}
              onChange={(v) => {
                void Haptics.selectionAsync().catch(() => {});
                onSelectAccount?.(id, v);
                setPickingAccount(false);
              }}
            />
          )}

          <View style={styles.trayActions}>
            {onRemind && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remind ${item.person}`}
                disabled={disabled}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => {});
                  onRemind(item.person, item.owedPaise, item.note || categoryName);
                }}
                style={({ pressed }) => [styles.quietAction, { opacity: pressed ? 0.65 : 1 }]}
              >
                <Text style={[typography.hint, { color: c.champagne, fontWeight: '600' }]}>
                  Remind
                </Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete IOU for ${item.person}`}
              disabled={disabled}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                onDelete?.(id, item.person, item.owedPaise);
              }}
              style={({ pressed }) => [styles.quietAction, { opacity: pressed ? 0.65 : 1 }]}
            >
              <Text style={[typography.hint, { color: c.secondary, fontWeight: '600' }]}>
                Delete
              </Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    paddingHorizontal: space.gutter,
    paddingVertical: 12,
    borderWidth: 1,
    gap: 10,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  identityTouch: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
  },
  textCol: {
    flex: 1,
    gap: 3,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  settlePill: {
    minHeight: 48,
    minWidth: 88,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tray: {
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 10,
  },
  trayAccountRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  trayActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 20,
  },
  quietAction: {
    minHeight: 44,
    minWidth: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
});
