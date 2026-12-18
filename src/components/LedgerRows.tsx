import { Text } from 'react-native';
import { useSession } from '../services/navigation';
import { type, useColors } from '../theme/tokens';
import { AppButton, AppCard, EmptyState } from './kit';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
export function LedgerRows({
  name,
  title,
  message,
}: {
  name: string;
  title: string;
  message: string;
}) {
  const c = useColors();
  const { ledger } = useSession();
  if (!ledger) return null;
  const { cache, status } = ledger;
  const rows: Array<[string, string, number?]> = [];
  if (cache.ready) {
    if (name === 'Accounts')
      for (const a of cache.list('accounts'))
        if (!a.data.isArchived) rows.push([a.id, a.data.name, a.data.balance]);
    if (name === 'Categories')
      for (const a of cache.list('categories'))
        rows.push([a.id, a.data.name + ' · ' + a.data.kind]);
    if (name === 'Budgets') {
      const labels = new Map(cache.list('categories').map((c) => [c.id, c.data.name]));
      for (const a of cache.list('budgets'))
        rows.push([a.id, labels.get(a.data.categoryId) ?? 'Category', a.data.limitPaise]);
    }
    if (name === 'Records' || name === 'Analysis') {
      const categories = new Map(cache.list('categories').map((r) => [r.id, r.data.name]));
      const totals = new Map<string, number>();
      for (const { id, data } of cache
        .list('transactions')
        .sort((a, b) => b.data.occurredAt.localeCompare(a.data.occurredAt))) {
        if (data.deletedAt) continue;
        const label = categories.get(data.categoryId ?? '') ?? data.type;
        if (name === 'Records') rows.push([id, label + ' · ' + data.type, data.amountPaise]);
        else if (data.type === 'expense')
          totals.set(label, (totals.get(label) ?? 0) + data.amountPaise);
      }
      totals.forEach((amount, label) => rows.push([label, label, amount]));
    }
  }
  return (
    <>
      {!!status && (
        <AppCard>
          <Text accessibilityLiveRegion="polite" style={[type.body, { color: c.ink }]}>
            {status}
          </Text>
          <AppButton label="Retry" onPress={() => void ledger.sync()} />
        </AppCard>
      )}
      {cache.ready && !rows.length && <EmptyState title={title} message={message} />}
      {rows.map(([id, label, amount]) => (
        <AppCard key={id}>
          <Text style={[type.body, { color: c.ink }]}>{label}</Text>
          {amount !== undefined && (
            <Text style={[type.section, type.numeric, { color: c.ink }]}>
              {currency.format(amount / 100)}
            </Text>
          )}
        </AppCard>
      ))}
    </>
  );
}
