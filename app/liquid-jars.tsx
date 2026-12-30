import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { BottomSheet } from '../src/components/BottomSheet';
import {
  LiquidBevelKeycap,
  LiquidJarSectionTransition,
  LiquidJarStage3D,
  LiquidJarSwitcher,
  LiquidJarToastBanner,
  LiquidJarsEmpty3D,
  LiquidPourKeycapRow,
  useLiquidGyroTilt,
} from '../src/components/LiquidJars3D';
import { Label, Problem, editor } from '../src/components/ui';
import {
  applyJarContribution,
  createStarterGoal,
  type LiquidJarItem,
} from '../src/services/liquidJars';
import { useLedger, useSession } from '../src/services/navigation';
import { money, view } from '../src/services/summary';

export default function LiquidJarsScreen() {
  const ledger = useLedger();
  const session = useSession();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { liquidTiltDeg, capsuleX, capsuleY, sensorActive, reduced } = useLiquidGyroTilt(true);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const summary = useMemo(() => view(ledger.cache), [ledger, session]);
  const { liquidJars } = summary;
  const { jars, totalCount } = liquidJars;

  const unlinkedBankSavings = useMemo(() => {
    const linkedIds = new Set(jars.map((j) => j.linkedAccountId).filter(Boolean));
    return summary.active
      .filter((a) => !linkedIds.has(a.id))
      .find(
        (a) =>
          a.data.name.toLowerCase().includes('indian bank') ||
          a.data.type === 'emergency' ||
          a.data.type === 'investment',
      );
  }, [jars, summary.active]);

  const activeJar = jars.find((j) => j.id === selectedId) ?? jars[0] ?? null;

  function showToast(message: string) {
    if (timerRef.current) clearTimeout(timerRef.current);
    setFeedback(message);
    timerRef.current = setTimeout(() => setFeedback(''), 2600);
  }

  function handleConnectAccount(accountId: string, name: string, balancePaise: number) {
    setError('');
    try {
      const targetPaise = Math.max(5_000_000, Math.ceil((Math.max(0, balancePaise) + 1_000_000) / 500_000) * 500_000);
      const createdId = ledger.save('goals', {
        title: name,
        targetPaise,
        savedPaise: Math.max(0, balancePaise),
        targetDate: null,
        color: 'emerald',
        icon: 'shield',
        linkedAccountId: accountId,
      });
      if (createdId) setSelectedId(createdId);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showToast(`Connected ${name} to Savings Jars`);
    } catch {
      setFeedback('');
      setError('Could not connect account. Try again.');
    }
  }

  function handleContribute(item: LiquidJarItem, deltaPaise: number): boolean {
    setError('');
    if (item.linkedAccountId) {
      void Haptics.selectionAsync().catch(() => {});
      router.push({
        pathname: '/quick-add',
        params: {
          type: 'transfer',
          to: item.linkedAccountId,
          upiAmount: String(deltaPaise / 100),
          upiNote: `Saved to ${item.title}`,
        },
      });
      return true;
    }
    try {
      const row = ledger.cache.list('goals').find((g) => g.id === item.id);
      if (!row) {
        setError('Savings jar not found.');
        return false;
      }
      const wasFunded = row.data.savedPaise >= row.data.targetPaise;
      const updated = applyJarContribution(row.data, deltaPaise);
      ledger.save('goals', updated, item.id);
      const isNowFunded = updated.savedPaise >= updated.targetPaise;
      if (!wasFunded && isNowFunded) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        showToast(`${item.title} reached 100% · Goal met`);
      } else {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        showToast(`Added ${money(deltaPaise)} to ${item.title}`);
      }
      return true;
    } catch {
      setFeedback('');
      setError('Could not update savings jar. Try again.');
      return false;
    }
  }

  function handleCreateStarter(template: 'emergency' | 'gadget') {
    setError('');
    try {
      const starter = createStarterGoal(template);
      const createdId = ledger.save('goals', starter);
      if (createdId) setSelectedId(createdId);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showToast(`Created ${starter.title} jar`);
    } catch {
      setFeedback('');
      setError('Could not create savings jar. Try again.');
    }
  }

  return (
    <BottomSheet
      title="Savings jars"
      footer={
        <View style={{ gap: 6, paddingTop: 8 }}>
          <Problem text={error} />
          <LiquidJarToastBanner message={feedback} />
          {!activeJar ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Custom jar"
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                editor('goals');
              }}
              style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
            >
              <Label small tone="champagne">
                Custom jar →
              </Label>
            </Pressable>
          ) : (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: totalCount > 1 ? 'space-between' : 'center',
                gap: 8,
              }}
            >
              {totalCount > 1 && (
                <Label small>{`${totalCount} jars · ${money(liquidJars.totalSavedPaise)} saved`}</Label>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="New savings jar"
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => {});
                  editor('goals');
                }}
                style={{
                  minHeight: 48,
                  minWidth: 48,
                  paddingHorizontal: 8,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Label small tone="champagne">
                  + New jar
                </Label>
              </Pressable>
            </View>
          )}
          {unlinkedBankSavings && (
            <LiquidBevelKeycap
              label={`Connect ${unlinkedBankSavings.data.name}`}
              hintLabel={`Link ${unlinkedBankSavings.data.name} account balance to Savings Jars`}
              highlight
              onPress={() =>
                handleConnectAccount(
                  unlinkedBankSavings.id,
                  unlinkedBankSavings.data.name,
                  unlinkedBankSavings.data.balance,
                )
              }
            />
          )}
        </View>
      }
    >
      {!activeJar ? (
        <LiquidJarSectionTransition index={0}>
          <View style={{ gap: 20, alignItems: 'center', paddingVertical: 12 }}>
            <LiquidJarsEmpty3D size={116} />
            <View style={{ alignItems: 'center', gap: 6 }}>
              <Label heading>No savings jars yet</Label>
              <Label small>Pick a starter or create your own.</Label>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, width: '100%' }}>
              <LiquidBevelKeycap
                flex
                label="Emergency · ₹50,000"
                hintLabel="Emergency Fund · ₹50,000"
                onPress={() => handleCreateStarter('emergency')}
              />
              <LiquidBevelKeycap
                flex
                label="Gadget · ₹25,000"
                hintLabel="Gadget Fund · ₹25,000"
                onPress={() => handleCreateStarter('gadget')}
              />
            </View>
          </View>
        </LiquidJarSectionTransition>
      ) : (
        <>
          {jars.length > 1 && (
            <LiquidJarSectionTransition index={0}>
              <LiquidJarSwitcher
                jars={jars}
                selectedId={activeJar.id}
                onSelect={(id) => {
                  setError('');
                  setSelectedId(id);
                }}
              />
            </LiquidJarSectionTransition>
          )}

          <LiquidJarSectionTransition key={activeJar.id} index={1}>
            <LiquidJarStage3D
              item={activeJar}
              sensorActive={sensorActive}
              reduced={reduced}
              liquidTiltDeg={liquidTiltDeg}
              capsuleX={capsuleX}
              capsuleY={capsuleY}
              onEdit={(id) => editor('goals', id)}
            />
          </LiquidJarSectionTransition>

          <LiquidJarSectionTransition index={2}>
            <LiquidPourKeycapRow item={activeJar} onContribute={handleContribute} />
          </LiquidJarSectionTransition>
        </>
      )}
    </BottomSheet>
  );
}
