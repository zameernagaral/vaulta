import { Alert, View } from 'react-native';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppButton, AppCard, EmptyState } from '../src/components/kit';
import { Label, Row } from '../src/components/ui';
import { useLedger } from '../src/services/navigation';

export default function SyncInspectorScreen() {
  const ledger = useLedger();
  const pending = ledger.cache.pendingList?.() ?? [];
  const syncedText = ledger.lastSyncedAt
    ? new Date(ledger.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : 'Not synced yet';

  return (
    <BottomSheet title="Sync Inspector">
      <AppCard>
        <View style={{ gap: 8 }}>
          <Row>
            <Label>Connection</Label>
            <Label tone={ledger.online ? 'champagne' : 'secondary'}>
              {ledger.online ? 'Online' : 'Offline'}
            </Label>
          </Row>
          <Row>
            <Label>Last synced</Label>
            <Label small>{syncedText}</Label>
          </Row>
          <Row>
            <Label>Pending changes</Label>
            <Label small>{pending.length}</Label>
          </Row>
          {!!ledger.status && <Label small tone="coral">{ledger.status}</Label>}
        </View>
      </AppCard>

      <AppButton
        label={ledger.status === 'Syncing…' ? 'Syncing…' : 'Sync now'}
        disabled={!ledger.online || ledger.status === 'Syncing…'}
        onPress={() => void ledger.sync()}
      />

      {pending.length === 0 ? (
        <EmptyState
          title="All caught up"
          message="Every local change is synced to Cloud Firestore."
        />
      ) : (
        <View style={{ gap: 10 }}>
          <Label small>Queued offline edits (FIFO)</Label>
          {pending.map((item, idx) => (
            <AppCard key={item.seq}>
              <Row>
                <View style={{ flex: 1, gap: 2 }}>
                  <Label>
                    #{idx + 1} · {item.change.kind}
                  </Label>
                  <Label small>
                    {item.change.data === null ? 'Delete' : 'Save'} · {item.change.date}
                  </Label>
                </View>
                <AppButton
                  label="Discard"
                  onPress={() =>
                    Alert.alert(
                      'Discard local edit?',
                      'This removes the queued offline change and keeps the cloud version.',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Discard',
                          style: 'destructive',
                          onPress: () => ledger.discardPendingAt(item.seq),
                        },
                      ],
                    )
                  }
                />
              </Row>
            </AppCard>
          ))}
        </View>
      )}
    </BottomSheet>
  );
}
