import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, BackHandler, Pressable, StyleSheet, Switch, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { BottomSheet } from '../src/components/BottomSheet';
import { CaptureScanner3D } from '../src/components/CaptureScanner3D';
import { Label } from '../src/components/ui';
import {
  approveAllQueued,
  approveQueuedItem,
  buildSampleNotification,
  dismissQueuedItem,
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
  type AutoCaptureState,
  type ParsedNotification,
} from '../src/services/autoCapture';
import { showDeviceSettings } from '../src/services/deviceSettings';
import { useLedger } from '../src/services/navigation';
import { autoCaptureAlertsEnabled, notifyAutoCaptured } from '../src/services/reminders';
import { displayMoney, useDiscreet } from '../src/services/discreet';
import { radius, type as typography, useColors } from '../src/theme/tokens';

const MODE_OPTIONS = [
  { id: 'smart', label: 'Smart Auto', detail: 'Save clear payments. Review the rest.' },
  { id: 'auto', label: 'Full Auto', detail: 'Save whenever the account and category are known.' },
  { id: 'review', label: 'Review First', detail: 'Approve each payment before it reaches your ledger.' },
] as const;

const SAMPLE_OPTIONS = [
  ['gpay', 'Google Pay · Chai Point'],
  ['salary', 'Salary credit'],
  ['bank_sms', 'Bank SMS · Swiggy'],
  ['unknown_vpa', 'Unknown UPI ID'],
] as const;
type CaptureView =
  | { screen: 'home' | 'settings' | 'queue' }
  | { screen: 'review'; itemId: string; from: 'home' | 'queue' }
  | { screen: 'recent'; itemId?: string };
const ENTER = FadeInDown.duration(180);
const REFLOW = LinearTransition.duration(200);
const TRANSACTION_LABEL = { expense: 'Expense', income: 'Income', transfer: 'Transfer' } as const;
const SIGN = { expense: '−', income: '+', transfer: '' } as const;
const DATE = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });

export default function AutoCaptureScreen() {
  const ledger = useLedger();
  const uid = ledger.cache.uid;
  const c = useColors();
  const reduced = useReducedMotion();
  const discreet = useDiscreet();
  const { width, fontScale } = useWindowDimensions();
  const stack = width / fontScale < 350;
  const { activity, txId } = useLocalSearchParams<{ activity?: string; txId?: string }>();

  const nativeAvailable = isNativeAutoCaptureAvailable();
  const [accessGranted, setAccessGranted] = useState<boolean | null>(null);
  const [captureEnabled, setCaptureEnabled] = useState(false);
  const [updatingCapture, setUpdatingCapture] = useState(false);
  const [updatingAlerts, setUpdatingAlerts] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState<boolean | null>(null);
  const [state, setState] = useState<AutoCaptureState>(() => getAutoCaptureState(uid));
  const [view, setView] = useState<CaptureView>(() =>
    activity === 'recent' ? { screen: 'recent', itemId: txId } : { screen: 'home' },
  );
  const [settingsSection, setSettingsSection] = useState<'mode' | 'samples' | null>(null);
  const [reviewActionsOpen, setReviewActionsOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const refreshNativeStatus = useCallback(async () => {
    if (!nativeAvailable) return;
    const [granted, enabled, alerts] = await Promise.all([
      isNotificationAccessEnabled(),
      isNativeCaptureEnabled(),
      autoCaptureAlertsEnabled(),
    ]);
    setAlertsEnabled(alerts);
    setAccessGranted(granted);
    setCaptureEnabled(enabled);
  }, [nativeAvailable]);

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

  useEffect(() => {
    if (activity === 'recent') setView({ screen: 'recent', itemId: txId });
  }, [activity, txId]);

  async function handleToggleCapture(next: boolean) {
    if (updatingCapture) return;
    void Haptics.selectionAsync().catch(() => {});
    setUpdatingCapture(true);
    await setNativeCaptureEnabled(next);
    const enabled = await isNativeCaptureEnabled();
    setCaptureEnabled(enabled);
    setUpdatingCapture(false);
    setStatusMessage(enabled !== next
      ? 'Capture setting could not be changed. Try again.'
      : enabled ? 'Auto-Capture is on.' : 'Auto-Capture paused.');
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

  async function handleEnableAlerts() {
    if (updatingAlerts) return;
    setUpdatingAlerts(true);
    const enabled = await autoCaptureAlertsEnabled(true);
    setAlertsEnabled(enabled);
    setUpdatingAlerts(false);
    if (enabled) setStatusMessage('Confirmation alerts are on.');
    else showDeviceSettings('Allow Vaulta notifications and enable Auto-captured transactions.');
  }

  function open(next: CaptureView) {
    setView(next);
    setStatusMessage('');
    setReviewActionsOpen(false);
    setSettingsSection(null);
    void Haptics.selectionAsync().catch(() => {});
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
      setView({ screen: 'recent', itemId: rec.txId });
      setStatusMessage(`Sample saved · ${displayMoney(rec.parsed.amountPaise, discreet)}`);
    } else if (result.queued.length > 0) {
      setView({ screen: 'home' });
      setStatusMessage('Sample added to Needs review.');
    } else if (result.skippedDuplicates > 0) {
      setStatusMessage('Duplicate alert. This transaction was already captured.');
    } else {
      setStatusMessage('Ignored as non-payment noise.');
    }
  }

  function handleApprove(itemId: string) {
    const rec = approveQueuedItem(ledger, itemId);
    if (rec) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setView({ screen: view.screen === 'review' ? view.from : 'home' });
      setStatusMessage(`Saved ${displayMoney(rec.parsed.amountPaise, discreet)} to ledger.`);
    } else {
      setReviewActionsOpen(true);
      setStatusMessage('Use Edit to check the transaction details.');
    }
  }

  function handleApproveAll() {
    const approved = approveAllQueued(ledger);
    if (approved.length > 0) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setStatusMessage(`Approved ${approved.length} ${approved.length === 1 ? 'transaction' : 'transactions'}.`);
    } else {
      setStatusMessage('Review the account and category on each item.');
    }
  }

  function handleDismiss(itemId: string) {
    void Haptics.selectionAsync().catch(() => {});
    dismissQueuedItem(uid, itemId);
    setView({ screen: view.screen === 'review' ? view.from : 'home' });
    setStatusMessage('Alert dismissed.');
  }

  function handleUndo(txId: string) {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    if (undoAutoCaptured(ledger, txId)) {
      setStatusMessage('Transaction undone and removed from your ledger.');
    }
  }

  const isLive = nativeAvailable && accessGranted === true && captureEnabled;
  const status = !nativeAvailable ? 'Preview mode' : accessGranted === null ? 'Checking access' :
    !accessGranted ? 'Setup needed' : isLive ? 'Listening' : 'Paused';
  const selectedMode = MODE_OPTIONS.find((mode) => mode.id === state.mode) ?? MODE_OPTIONS[0];
  const currentReview = view.screen === 'review' ? state.queue.find((item) => item.id === view.itemId) : undefined;
  const screen = view.screen === 'review' && !currentReview ? view.from : view.screen;
  const parentScreen = view.screen === 'review' ? view.from : 'home';
  const nextReview = state.queue.at(-1);
  const reviewData = currentReview?.parsed;
  const readyToApprove = !!reviewData?.accountId &&
    (reviewData.type === 'transfer' ? !!reviewData.toAccountId : !!reviewData.categoryId);
  const editReview = currentReview ? () => router.push({
    pathname: '/quick-add', params: { captureId: currentReview.id },
  }) : undefined;
  const highlighted = txId ? state.recent.find((record) => record.txId === txId) : undefined;
  const recent = highlighted
    ? [highlighted, ...state.recent.filter((record) => record.txId !== txId)].slice(0, 10)
    : state.recent.slice(0, 10);
  const hasAccess = accessGranted === true;

  useFocusEffect(useCallback(() => {
    if (screen === 'home') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setView({ screen: parentScreen });
      setStatusMessage('');
      return true;
    });
    return () => sub.remove();
  }, [parentScreen, screen]));

  function showReview(id: string, from: 'home' | 'queue') {
    open({ screen: 'review', itemId: id, from });
  }

  function paymentDetails(parsed: ParsedNotification) {
    const date = new Date(parsed.occurredAt);
    const dateLabel = Number.isNaN(+date) ? null : DATE.format(date);
    const account = parsed.accountName ?? 'Account needed';
    const destination = parsed.type === 'transfer'
      ? ledger.cache.list('accounts').find((row) => row.id === parsed.toAccountId)?.data.name ?? 'Destination needed'
      : undefined;
    return (
      <View style={styles.details}>
        <Label small>{[TRANSACTION_LABEL[parsed.type], parsed.sourceApp, dateLabel].filter(Boolean).join(' · ')}</Label>
        <Label small>{destination ? `${account} → ${destination}` : account}{parsed.categoryName ? ` · ${parsed.categoryName}` : ''}</Label>
      </View>
    );
  }

  const captureSetup = accessGranted === false
    ? <CaptureButton label="Allow notification access" onPress={handleOpenAccess} primary />
    : hasAccess && !captureEnabled
      ? <CaptureButton label="Resume capture" onPress={() => void handleToggleCapture(true)} disabled={updatingCapture} primary />
      : null;

  return (
    <BottomSheet
      title="Auto-Capture"
      expanded
      footer={statusMessage ? (
        <Animated.View
          key={statusMessage}
          entering={reduced ? undefined : ENTER}
          style={[styles.feedback, { backgroundColor: c.canvas, borderColor: c.edge }]}
        >
          <Text accessibilityLiveRegion="polite" style={[typography.hint, styles.flex, { color: c.ink }]}>
            {statusMessage}
          </Text>
          <CaptureButton label="×" accessibilityLabel="Dismiss status message" onPress={() => setStatusMessage('')} />
        </Animated.View>
      ) : undefined}
    >
      <Animated.View key={screen} entering={reduced ? undefined : ENTER} style={styles.section}>
        {screen === 'home' && (
          <>
            <View style={[styles.status, { borderBottomColor: c.edge }]}>
              <View style={styles.statusLabel}>
                <CaptureScanner3D active={isLive} lastSavedId={state.recent[0]?.id} />
                <Text style={[typography.body, styles.medium, { color: isLive ? c.champagne : c.secondary }]}>{status}</Text>
                {isLive && alertsEnabled === false && <Label small>Alerts off</Label>}
              </View>
              <CaptureButton label="Settings" onPress={() => open({ screen: 'settings' })} />
            </View>

            {nextReview ? (
              <View style={[styles.focus, { borderColor: c.edge, backgroundColor: c.metal }]}>
                <Label small>{state.queue.length === 1 ? '1 payment to review' : `${state.queue.length} payments to review`}</Label>
                <PaymentSummary parsed={nextReview.parsed} discreet={discreet} stack={stack} />
                <CaptureButton label="Review payment" primary onPress={() => showReview(nextReview.id, 'home')} />
              </View>
            ) : (
              <View style={styles.empty}>
                {captureSetup ? (
                  <>
                    <Label>{accessGranted === false ? 'Let Vaulta read bank and payment notifications.' :
                      'Resume capture to pick up new payments.'}</Label>
                    {captureSetup}
                  </>
                ) : (
                  <>
                    <Label heading>You’re caught up</Label>
                    <Label small>{nativeAvailable ? 'Payments that need your input will appear here.' :
                      'Live capture requires the Android app.'}</Label>
                  </>
                )}
              </View>
            )}

            <View style={[styles.list, { borderTopColor: c.edge }]}>
              {state.queue.length > 1 && (
                <CaptureLink label="View review queue" onPress={() => open({ screen: 'queue' })} />
              )}
              <CaptureLink label="Recent activity" onPress={() => open({ screen: 'recent' })} />
            </View>
          </>
        )}

        {screen !== 'home' && (
          <View style={styles.pageHeader}>
            <CaptureButton label="‹ Back" accessibilityLabel={parentScreen === 'queue' ? 'Back to review queue' : 'Back to Auto-Capture'}
              onPress={() => open({ screen: parentScreen })} />
            <Label heading>{screen === 'review' ? 'Review payment' : screen === 'queue' ? 'Review queue' :
              screen === 'recent' ? 'Recent activity' : 'Settings'}</Label>
          </View>
        )}

        {screen === 'review' && currentReview && (
          <View style={[styles.focus, { borderColor: c.edge, backgroundColor: c.metal }]}>
            <PaymentSummary parsed={currentReview.parsed} discreet={discreet} stack={stack} />
            {paymentDetails(currentReview.parsed)}
            {currentReview.reason !== 'Waiting for review' && <Label small tone="amber">{currentReview.reason}</Label>}
            <CaptureButton
              label={readyToApprove ? 'Approve payment' : 'Fill in missing details'}
              primary
              onPress={readyToApprove ? () => handleApprove(currentReview.id) : editReview}
            />
            <CaptureLink label="More actions" expanded={reviewActionsOpen} onPress={() => setReviewActionsOpen(!reviewActionsOpen)} />
            {reviewActionsOpen && (
              <Animated.View entering={reduced ? undefined : ENTER} style={styles.actions}>
                {readyToApprove && <CaptureButton label="Edit" onPress={editReview} />}
                <CaptureButton label="Dismiss alert" onPress={() => handleDismiss(currentReview.id)} />
              </Animated.View>
            )}
          </View>
        )}

        {screen === 'queue' && (
          <>
            {state.queue.length === 0 ? <Label small>No payments to review.</Label> : (
              <View style={[styles.list, { borderTopColor: c.edge }]}>
                {[...state.queue].reverse().map((item) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityHint="Opens payment review"
                    onPress={() => showReview(item.id, 'queue')}
                    style={({ pressed }) => [styles.listRow, { backgroundColor: pressed ? c.metal : 'transparent', borderBottomColor: c.edge }]}
                  >
                    <PaymentSummary parsed={item.parsed} discreet={discreet} stack={stack} />
                  </Pressable>
                ))}
              </View>
            )}
            {state.queue.length > 1 && <CaptureButton label="Approve all ready payments" onPress={handleApproveAll} />}
          </>
        )}

        {screen === 'recent' && (
          recent.length === 0 ? <Label small>No captures yet.</Label> : (
            <View style={[styles.list, { borderTopColor: c.edge }]}>
              {recent.map((record) => {
                const expanded = view.screen === 'recent' && view.itemId === record.txId;
                return (
                  <Animated.View key={record.id} layout={reduced ? undefined : REFLOW} style={[styles.recentRow, { borderBottomColor: c.edge }]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded }}
                      onPress={() => setView({ screen: 'recent', itemId: expanded ? undefined : record.txId })}
                      style={({ pressed }) => [styles.listRow, { backgroundColor: expanded || pressed ? c.metal : 'transparent' }]}
                    >
                      <PaymentSummary parsed={record.parsed} discreet={discreet} stack={stack} />
                      {record.undone && <Label small>Undone</Label>}
                    </Pressable>
                    {expanded && (
                      <Animated.View entering={reduced ? undefined : ENTER} style={[styles.recentDetails, { backgroundColor: c.metal }]}>
                        {paymentDetails(record.parsed)}
                        {!record.undone && (
                          <View style={styles.actions}>
                            <CaptureButton label="Edit" onPress={() => router.push({
                              pathname: '/quick-add',
                              params: { id: record.txId, source: 'auto-capture' },
                            })} />
                            <CaptureButton label="Undo" onPress={() => handleUndo(record.txId)} />
                          </View>
                        )}
                      </Animated.View>
                    )}
                  </Animated.View>
                );
              })}
            </View>
          )
        )}

        {screen === 'settings' && (
          <View style={[styles.list, { borderTopColor: c.edge }]}>
            {accessGranted === false && captureSetup}
            {hasAccess && (
              <>
                <View style={[styles.switchRow, { borderBottomColor: c.edge }]}>
                  <Label>Background capture</Label>
                  <Switch
                    accessibilityLabel="Background capture"
                    disabled={updatingCapture}
                    value={captureEnabled}
                    trackColor={{ true: c.champagne, false: c.edge }}
                    thumbColor={c.canvas}
                    onValueChange={handleToggleCapture}
                  />
                </View>
                {alertsEnabled === false ? (
                  <CaptureLink label="Enable confirmation alerts" disabled={updatingAlerts} onPress={() => void handleEnableAlerts()} />
                ) : alertsEnabled === true && <Text style={[styles.listRow, typography.body, { color: c.secondary }]}>Confirmation alerts on</Text>}
              </>
            )}
            <CaptureLink
              label={`Capture mode · ${selectedMode.label}`}
              expanded={settingsSection === 'mode'}
              onPress={() => setSettingsSection(settingsSection === 'mode' ? null : 'mode')}
            />
            {settingsSection === 'mode' && (
              <Animated.View entering={reduced ? undefined : ENTER}>
                {MODE_OPTIONS.map(({ id, label, detail }) => (
                  <Pressable
                    key={id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: state.mode === id }}
                    onPress={() => {
                      setAutoCaptureMode(uid, id);
                      setSettingsSection(null);
                      void Haptics.selectionAsync().catch(() => {});
                    }}
                    style={({ pressed }) => [styles.mode, { backgroundColor: pressed || state.mode === id ? c.metal : 'transparent' }]}
                  >
                    <View style={[styles.radio, { borderColor: state.mode === id ? c.champagne : c.edge }]}>
                      {state.mode === id && <View style={[styles.dot, { backgroundColor: c.champagne }]} />}
                    </View>
                    <View style={styles.flex}>
                      <Label>{label}</Label>
                      <Label small>{detail}</Label>
                    </View>
                  </Pressable>
                ))}
              </Animated.View>
            )}
            <CaptureLink
              label="Try a sample payment"
              expanded={settingsSection === 'samples'}
              onPress={() => setSettingsSection(settingsSection === 'samples' ? null : 'samples')}
            />
            {settingsSection === 'samples' && (
              <Animated.View entering={reduced ? undefined : ENTER} style={styles.sampleList}>
                <Label small>Samples can appear in your ledger. You can undo a saved sample.</Label>
                {SAMPLE_OPTIONS.map(([kind, label]) => (
                  <CaptureLink key={kind} label={label} onPress={() => handleSimulate(kind)} />
                ))}
              </Animated.View>
            )}
          </View>
        )}
      </Animated.View>
    </BottomSheet>
  );
}

function PaymentSummary({
  parsed, discreet, stack,
}: { parsed: ParsedNotification; discreet: boolean; stack: boolean }) {
  const c = useColors();
  const amount = `${discreet ? '' : SIGN[parsed.type]}${displayMoney(parsed.amountPaise, discreet)}`;
  return (
    <View style={[styles.split, stack && styles.stack]}>
      <Text style={[typography.body, styles.medium, !stack && styles.flex, { color: c.ink }]}>
        {parsed.merchant || parsed.upiId || parsed.sourceApp}
      </Text>
      <Text
        accessibilityLabel={discreet ? 'Amount hidden' : amount}
        style={[typography.body, typography.numeric, { color: c.ink, flexShrink: 1, maxWidth: '100%' }]}
      >
        {amount.replaceAll(',', ',\u200b')}
      </Text>
    </View>
  );
}

function CaptureButton({
  label, onPress, primary = false, disabled, accessibilityLabel,
}: { label: string; onPress?: () => void; primary?: boolean; disabled?: boolean; accessibilityLabel?: string }) {
  const c = useColors();
  const reduced = useReducedMotion();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.action,
        primary && styles.primary,
        {
          backgroundColor: primary ? c.champagne : pressed ? c.metal : 'transparent',
          transform: [{ scale: pressed && !reduced ? 0.98 : 1 }],
        },
      ]}
    >
      <Text style={[typography.hint, styles.medium, { color: primary ? c.canvas : c.ink, textAlign: 'center' }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function CaptureLink({
  label, onPress, expanded, disabled,
}: { label: string; onPress: () => void; expanded?: boolean; disabled?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded, disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.link, { backgroundColor: pressed ? c.metal : 'transparent', borderBottomColor: c.edge },
      ]}
    >
      <Label>{label}</Label>
      <Text importantForAccessibility="no" style={[typography.body, { color: c.secondary }]}>
        {expanded === undefined ? '›' : expanded ? '−' : '+'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 20 },
  flex: { flex: 1, minWidth: 0 },
  medium: { fontWeight: '600' },
  split: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  stack: { flexDirection: 'column' },
  status: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  statusLabel: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingVertical: 4, flexShrink: 1 },
  empty: { gap: 8, paddingVertical: 14 },
  focus: { gap: 12, padding: 16, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.card },
  details: { gap: 2 },
  pageHeader: { gap: 2, alignItems: 'flex-start' },
  list: { borderTopWidth: StyleSheet.hairlineWidth },
  link: {
    minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 9,
    paddingHorizontal: 8, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth,
  },
  listRow: { minHeight: 56, paddingHorizontal: 8, paddingVertical: 12, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  recentRow: { borderBottomWidth: StyleSheet.hairlineWidth },
  recentDetails: { paddingHorizontal: 8, paddingBottom: 8, gap: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  action: { paddingHorizontal: 10, paddingVertical: 8, minHeight: 48, minWidth: 48, justifyContent: 'center', borderRadius: radius.control },
  primary: { alignSelf: 'stretch' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 8 },
  mode: { flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 48, padding: 10 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  sampleList: { paddingTop: 8, gap: 4 },
  feedback: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, paddingRight: 4,
    borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.control,
  },
});
