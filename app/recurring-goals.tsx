import { BottomSheet } from '../src/components/BottomSheet';
import { EmptyState } from '../src/components/kit';

export default function RecurringGoals() {
  return (
    <BottomSheet title="Bills and goals">
      <EmptyState
        title="No recurring bills yet"
        message="Rent, recharge and subscriptions will appear here."
      />
      <EmptyState title="No savings jars yet" message="Your savings targets will appear here." />
    </BottomSheet>
  );
}
