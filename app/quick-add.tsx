import { useState } from 'react';
import { router } from 'expo-router';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppButton, AppInput } from '../src/components/kit';
import { useSession } from '../src/services/navigation';
import { parseExpense } from '../src/services/spending';

export default function QuickAdd() {
  const { ledger } = useSession();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  function save() {
    if (!ledger || saved) return;
    try {
      ledger.save('transactions', parseExpense(draft, ledger.cache));
      setSaved(true);
    } catch {
      setError('Check the amount, category and account. Try 180 snacks upi lite.');
    }
  }
  return (
    <BottomSheet
      title="Quick Entry"
      dirty={!!draft && !saved}
      footer={
        <AppButton
          label={saved ? 'Done' : 'Save expense'}
          disabled={!ledger?.cache.ready || !draft.trim()}
          onPress={saved ? () => router.back() : save}
        />
      }
    >
      <AppInput
        label={saved ? 'Saved locally' : 'Expense'}
        editable={!saved}
        placeholder="Try 180 snacks upi lite"
        value={draft}
        onChangeText={setDraft}
        error={error}
      />
    </BottomSheet>
  );
}
