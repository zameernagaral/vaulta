import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppButton } from '../src/components/kit';
import { Choices, Label } from '../src/components/ui';
import {
  approveAllQueued,
  approveQueuedItem,
  buildSampleNotification,
  dismissQueuedItem,
  drainNativeEvents,
  getAutoCaptureState,
  isNativeAutoCaptureAvailable,
  isNativeCaptureEnabled,
  isNotificationAccessEnabled,
  openNotificationAccessSettings,
  processIncomingNotifications,
  setAutoCaptureMode,
  setNativeCaptureEnabled,
  subscribeAutoCaptureState,
  undoAutoCaptured,
  type AutoCaptureMode,
  type AutoCaptureState,
} from '../src/services/autoCapture';
import { useLedger } from '../src/services/navigation';
import { notifyAutoCaptured } from '../src/services/reminders';
import { money } from '../src/services/summary';
import { radius, type as typography, useColors } from '../src/theme/tokens';

const MODE_OPTIONS: readonly (readonly [AutoCaptureMode, string])[] = [
  ['smart', 'Smart Auto'],
  ['auto', 'Full Auto'],
  ['review', 'Review First'],
];

const MODE_HINTS: Record<AutoCaptureMode, string> = {
  smart:
    'Clear UPI, card, and bank payments auto-save with an Edit/Undo alert. Ambiguous ones wait below.',
  auto: 'Every detected payment or income saves straight into your ledger immediately.',
  review: 'Every detected payment waits in Needs Review until you tap Approve.',
};

export default function AutoCaptureScreen() {
  const ledger = useLedger();
  const uid = ledger.cache.uid;
  const c = useColors();
  const reduced = useReducedMotion();

  const nativeAvailable = isNativeAutoCaptureAvailable();
  const [accessGranted, setAccessGranted] = useState(false);
  const [captureEnabled, setCaptureEnabled] = useState(true);
  const [state, setState] = useState<AutoCaptureState>(() => getAutoCaptureState(uid));
  const [statusMessage, setStatusMessage] = useState('');

  const refreshNativeStatus = useCallback(async () => {
    if (!nativeAvailable) return;
    const [granted, enabled] = await Promise.all([
      isNotificationAccessEnabled(),
      isNativeCaptureEnabled(),
    ]);
    setAccessGranted(granted);
    setCaptureEnabled(enabled);
    if (granted && enabled) {
      const events = await drainNativeEvents();
      if (events.length > 0) {
        processIncomingNotifications(ledger, events, (rec) => {
          void notifyAutoCaptured(
            uid,
            rec.txId,
            rec.parsed.type,
            rec.parsed.amountPaise,
            rec.parsed.merchant,
            rec.parsed.categoryName,
            rec.parsed.sourceApp,
          );
        });
      }
    }
  }, [ledger, nativeAvailable, uid]);

  useEffect(() => {
    void refreshNativeStatus();
    const unsubState = subscribeAutoCaptureState(() => {
      setState(getAutoCaptureState(uid));
    });
    const appSub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refreshNativeStatus();
    });
    return () => {
      unsubState();
      appSub.remove();
    };
  }, [refreshNativeStatus, uid]);

  async function handleToggleCapture(next: boolean) {
    void Haptics.selectionAsync().catch(() => {});
    setCaptureEnabled(next);
    await setNativeCaptureEnabled(next);
    setStatusMessage(next ? 'Background auto-capture is on.' : 'Background auto-capture paused.');
  }

  async function handleOpenAccess() {
    void Haptics.selectionAsync().catch(() => {});
    const opened = await openNotificationAccessSettings();
    if (!opened) {
      setStatusMessage(
        'Open Android Settings → Notifications → Notification access → enable Vaulta.',
      );
    }
  }

  function handleSimulate(kind: 'gpay' | 'salary' | 'bank_sms' | 'unknown_vpa') {
    void Haptics.selectionAsync().catch(() => {});
    const sample = buildSampleNotification(kind);
    const result = processIncomingNotifications(ledger, [sample], (rec) => {
      void notifyAutoCaptured(
        uid,
        rec.txId,
        rec.parsed.type,
        rec.parsed.amountPaise,
        rec.parsed.merchant,
        rec.parsed.categoryName,
        rec.parsed.sourceApp,
      );
    });

    if (result.autoSaved.length > 0) {
      const rec = result.autoSaved[0];
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setStatusMessage(
        `Auto-added ${rec.parsed.type === 'income' ? '+' : ''}${money(rec.parsed.amountPaise)} · ${rec.parsed.merchant || rec.parsed.sourceApp}`,
      );
    } else if (result.queued.length > 0) {
      setStatusMessage('Added to Needs Review below — tap Approve or Edit.');
    } else if (result.skippedDuplicates > 0) {
      setStatusMessage('Duplicate blocked — same amount was already logged within 3 minutes.');
    } else {
      setStatusMessage('Ignored as non-payment noise.');
    }
  }

  function handleApprove(itemId: string) {
    const rec = approveQueuedItem(ledger, itemId);
    if (rec) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setStatusMessage(`Saved ${money(rec.parsed.amountPaise)} to ledger.`);
    }
  }

  function handleApproveAll() {
    const approved = approveAllQueued(ledger);
    if (approved.length > 0) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setStatusMessage(`Approved ${approved.length} transactions.`);
    }
  }

  function handleDismiss(itemId: string) {
    void Haptics.selectionAsync().catch(() => {});
    dismissQueuedItem(uid, itemId);
  }

  function handleUndo(txId: string) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    if (undoAutoCaptured(ledger, txId)) {
      setStatusMessage('Transaction undone and removed from your ledger.');
    }
  }

  return (
    <BottomSheet
      title="Auto-Capture"
      footer={
        statusMessage ? (
          <Label small tone="champagne">
            {statusMessage}
          </Label>
        ) : undefined
      }
    >
      {/* Status & Permission Card */}
      <Animated.View
        entering={reduced ? undefined : FadeInDown.duration(180)}
        style={[
          styles.card,
          {
            backgroundColor: c.metal,
            borderColor: accessGranted && captureEnabled ? c.champagne : c.raised,
          },
        ]}
      >
        <View style={styles.cardHeader}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[typography.body, { color: c.ink, fontWeight: '700' }]}>
              {!nativeAvailable
                ? 'APK build required for live capture'
                : accessGranted
                  ? captureEnabled
                    ? 'Listening for UPI & bank alerts'
                    : 'Auto-capture is paused'
                  : 'Allow Notification Access'}
            </Text>
            <Text style={[typography.hint, { color: c.secondary }]}>
              {!nativeAvailable
                ? 'Notification listening runs inside your installed Android APK. You can test Smart Auto-Add below right now.'
                : accessGranted
                  ? 'Reads GPay, PhonePe, Paytm, Amazon Pay, CRED, and bank SMS alerts on-device. OTPs and promos are ignored.'
                  : 'Turn on Vaulta in Android Notification Access once so payments are captured automatically — zero SMS permission needed.'}
            </Text>
          </View>
          {nativeAvailable && accessGranted && (
            <Switch
              accessibilityLabel="Toggle background auto-capture"
              value={captureEnabled}
              trackColor={{ true: c.champagne, false: c.raised }}
              onValueChange={handleToggleCapture}
            />
          )}
        </View>

        {nativeAvailable && !accessGranted && (
          <View style={{ marginTop: 12 }}>
            <AppButton
              label="Enable Notification Access"
              onPress={handleOpenAccess}
            />
          </View>
        )}
      </Animated.View>

      {/* Mode Selector */}
      <View style={{ gap: 8 }}>
        <Label small tone="secondary">
          HOW DETECTED PAYMENTS ARE HANDLED
        </Label>
        <Choices
          wrap
          items={MODE_OPTIONS}
          value={state.mode}
          onChange={(next) => {
            if (next !== 'smart' && next !== 'auto' && next !== 'review') return;
            void Haptics.selectionAsync().catch(() => {});
            setAutoCaptureMode(uid, next);
          }}
        />
        <Text style={[typography.hint, { color: c.secondary }]}>{MODE_HINTS[state.mode]}</Text>
      </View>

      {/* Needs Review Queue */}
      <View style={{ gap: 10 }}>
        <View style={styles.sectionHeader}>
          <Label small tone="secondary">
            NEEDS REVIEW ({state.queue.length})
          </Label>
          {state.queue.length > 1 && (
            <Pressable
              accessibilityRole="button"
              onPress={handleApproveAll}
              style={styles.inlineLink}
            >
              <Text style={[typography.hint, { color: c.champagne, fontWeight: '700' }]}>
                Approve all
              </Text>
            </Pressable>
          )}
        </View>

        {state.queue.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: c.metal, borderColor: c.raised }]}>
            <Text style={[typography.hint, { color: c.secondary }]}>
              No ambiguous payments waiting for review.
            </Text>
          </View>
        ) : (
          state.queue.map((item) => {
            const isIncome = item.parsed.type === 'income';
            return (
              <View
                key={item.id}
                style={[styles.itemCard, { backgroundColor: c.metal, borderColor: c.raised }]}
              >
                <View style={styles.itemTop}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[typography.body, { color: c.ink, fontWeight: '600' }]}>
                      {item.parsed.merchant || item.parsed.upiId || item.parsed.sourceApp}
                    </Text>
                    <Text style={[typography.hint, { color: c.secondary }]}>
                      {item.parsed.sourceApp} · {item.parsed.categoryName ?? 'Uncategorized'} ·{' '}
                      {item.reason}
                    </Text>
                  </View>
                  <Text
                    style={[
                      typography.body,
                      {
                        color: isIncome ? c.champagne : c.coral,
                        fontWeight: '700',
                        fontVariant: ['tabular-nums'],
                      },
                    ]}
                  >
                    {isIncome ? '+' : '−'}
                    {money(item.parsed.amountPaise)}
                  </Text>
                </View>

                <View style={styles.actionRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => handleApprove(item.id)}
                    style={[styles.pillBtn, { backgroundColor: c.champagne }]}
                  >
                    <Text style={[typography.hint, { color: c.canvas, fontWeight: '700' }]}>
                      Approve
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      handleDismiss(item.id);
                      router.push({
                        pathname: '/upi-quick-fill',
                        params: { text: item.parsed.rawText },
                      });
                    }}
                    style={[styles.pillBtn, { backgroundColor: c.raised }]}
                  >
                    <Text style={[typography.hint, { color: c.ink, fontWeight: '600' }]}>
                      Edit
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => handleDismiss(item.id)}
                    style={[styles.pillBtn, { backgroundColor: 'transparent' }]}
                  >
                    <Text style={[typography.hint, { color: c.secondary }]}>Dismiss</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Recently Auto-Added */}
      <View style={{ gap: 10 }}>
        <Label small tone="secondary">
          RECENTLY AUTO-ADDED ({state.recent.filter((r) => !r.undone).length})
        </Label>
        {state.recent.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: c.metal, borderColor: c.raised }]}>
            <Text style={[typography.hint, { color: c.secondary }]}>
              Auto-added transactions will appear here with 1-tap Undo & Edit.
            </Text>
          </View>
        ) : (
          state.recent.slice(0, 10).map((rec) => {
            const isIncome = rec.parsed.type === 'income';
            return (
              <View
                key={rec.id}
                style={[
                  styles.itemCard,
                  {
                    backgroundColor: c.metal,
                    borderColor: c.raised,
                    opacity: rec.undone ? 0.5 : 1,
                  },
                ]}
              >
                <View style={styles.itemTop}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text
                      style={[
                        typography.body,
                        {
                          color: c.ink,
                          fontWeight: '600',
                          textDecorationLine: rec.undone ? 'line-through' : 'none',
                        },
                      ]}
                    >
                      {rec.parsed.merchant || rec.parsed.sourceApp}
                    </Text>
                    <Text style={[typography.hint, { color: c.secondary }]}>
                      {rec.parsed.categoryName ?? 'Expense'} · {rec.parsed.accountName ?? 'Account'} ·{' '}
                      {rec.parsed.sourceApp}
                    </Text>
                  </View>
                  <Text
                    style={[
                      typography.body,
                      {
                        color: isIncome ? c.champagne : c.coral,
                        fontWeight: '700',
                        fontVariant: ['tabular-nums'],
                      },
                    ]}
                  >
                    {isIncome ? '+' : '−'}
                    {money(rec.parsed.amountPaise)}
                  </Text>
                </View>

                {!rec.undone ? (
                  <View style={styles.actionRow}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => handleUndo(rec.txId)}
                      style={[styles.pillBtn, { backgroundColor: c.raised }]}
                    >
                      <Text style={[typography.hint, { color: c.coral, fontWeight: '600' }]}>
                        Undo
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        router.push({ pathname: '/editor', params: { id: rec.txId } })
                      }
                      style={[styles.pillBtn, { backgroundColor: c.raised }]}
                    >
                      <Text style={[typography.hint, { color: c.ink, fontWeight: '600' }]}>
                        Edit
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <Text style={[typography.hint, { color: c.secondary }]}>Undone</Text>
                )}
              </View>
            );
          })
        )}
      </View>

      {/* Test Simulator */}
      <View style={{ gap: 8 }}>
        <Label small tone="secondary">
          TEST SMART AUTO-ADD
        </Label>
        <View style={styles.simGrid}>
          {(
            [
              ['gpay', 'GPay ₹180'],
              ['salary', 'Salary +₹45k'],
              ['bank_sms', 'Bank SMS ₹450'],
              ['unknown_vpa', 'Unknown VPA ₹320'],
            ] as const
          ).map(([kind, label]) => (
            <Pressable
              key={kind}
              accessibilityRole="button"
              onPress={() => handleSimulate(kind)}
              style={[styles.simChip, { backgroundColor: c.metal, borderColor: c.raised }]}
            >
              <Text style={[typography.hint, { color: c.champagne, fontWeight: '600' }]}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inlineLink: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  emptyBox: {
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
  },
  itemCard: {
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 10,
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pillBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.control,
    minHeight: 36,
    justifyContent: 'center',
  },
  simGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  simChip: {
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 40,
    justifyContent: 'center',
  },
});
