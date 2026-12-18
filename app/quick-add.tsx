import { useState } from 'react';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppInput } from '../src/components/kit';

export default function QuickAdd() {
  const [draft, setDraft] = useState('');
  return (
    <BottomSheet title="Quick Entry" dirty={!!draft}>
      <AppInput
        label="Draft only"
        placeholder="Try 180 snacks upi lite"
        value={draft}
        onChangeText={setDraft}
      />
    </BottomSheet>
  );
}
