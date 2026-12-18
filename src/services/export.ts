import { File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import type { Ledger } from './ledger';
import type { Entry } from './model';

export function csvText(rows: { id: string; data: Entry }[]) {
  const quote = (cell: unknown) => {
    const text = String(cell ?? '');
    const safe = typeof cell === 'string' && /^\s*[=+@-]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return [
    'id,occurredAt,type,amountPaise,accountId,toAccountId,categoryId,note,linkedExpenseId',
    ...rows
      .filter((r) => !r.data.deletedAt)
      .map(({ id, data: t }) =>
        [
          id,
          t.occurredAt,
          t.type,
          t.amountPaise,
          t.accountId,
          t.toAccountId,
          t.categoryId,
          t.note,
          t.linkedExpenseId ?? '',
        ]
          .map(quote)
          .join(','),
      ),
  ].join('\r\n');
}
export class SharingUnavailable extends Error {}
export async function exportLedger(ledger: Ledger, csv: boolean) {
  if (!(await isAvailableAsync())) throw new SharingUnavailable();
  const data = await ledger.backup(csv);
  const file = new File(Paths.cache, 'Vaulta-' + Date.now() + (csv ? '.csv' : '.json'));
  try {
    file.create();
    file.write(
      csv ? csvText(data.transactions) : JSON.stringify({ schemaVersion: 1, ...data }, null, 2),
    );
    await shareAsync(file.uri, { mimeType: csv ? 'text/csv' : 'application/json' });
  } finally {
    if (file.exists) file.delete();
  }
}
