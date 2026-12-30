import type { Ledger } from './ledger';
import { key, models, type Entry } from './model';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 2000;

export type ImportPreview = {
  source: 'json' | 'csv';
  entries: { id?: string; data: Entry }[];
  skipped: number;
  warnings: string[];
};

/** Parses RFC-4180 CSV text into rows of unescaped string cells. */
export function parseCsvRows(raw: string): string[][] {
  if (raw.length > MAX_IMPORT_BYTES) throw Error('Import file is too large (max 5 MB).');
  const text = raw.replace(/^\ufeff/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) {
        if (rows.length >= MAX_IMPORT_ROWS + 1) throw Error('Import exceeds 2,000 rows.');
        rows.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim().length > 0)) rows.push(row);
  return rows;
}

/** Validates a Vaulta v1 JSON backup and extracts valid transactions for dry-run preview. */
export function previewJsonBackup(raw: string): ImportPreview {
  if (raw.length > MAX_IMPORT_BYTES) throw Error('Import file is too large (max 5 MB).');
  const warnings: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw Error('Invalid JSON backup file.');
  }
  if (!parsed || typeof parsed !== 'object') throw Error('Invalid backup structure.');
  const obj = parsed as Record<string, unknown>;
  if (obj.schemaVersion !== 1) throw Error('Unsupported backup schema version.');

  const rawTxs = Array.isArray(obj.transactions) ? obj.transactions : [];
  if (rawTxs.length > MAX_IMPORT_ROWS) throw Error('Import exceeds 2,000 rows.');
  const entries: { id?: string; data: Entry }[] = [];
  let skipped = 0;

  for (const item of rawTxs) {
    const candidate = item && typeof item === 'object' && 'data' in item ? (item as { id?: string; data: unknown }) : null;
    if (!candidate) {
      skipped += 1;
      continue;
    }
    const res = models.transactions.safeParse(candidate.data);
    if (!res.success || res.data.deletedAt) {
      skipped += 1;
      continue;
    }
    const safeId =
      typeof candidate.id === 'string' && key.safeParse(candidate.id).success
        ? candidate.id
        : undefined;
    entries.push({ id: safeId, data: res.data });
  }
  if (skipped > 0) warnings.push(`${skipped} invalid or deleted rows skipped.`);
  return { source: 'json', entries, skipped, warnings };
}

/** Parses Vaulta or MyMoney CSV exports into validated Entry candidates. */
export function previewCsvImport(
  raw: string,
  accounts: readonly { id: string; name: string }[],
  categories: readonly { id: string; name: string; kind: 'income' | 'expense' }[],
): ImportPreview {
  const rows = parseCsvRows(raw);
  if (rows.length < 2) throw Error('CSV needs a header row and at least one entry.');

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => header.findIndex((h) => names.some((n) => h.includes(n)));

  const dateIdx = col('date', 'time');
  const timeIdx = header.findIndex((h) => h === 'time');
  const typeIdx = col('type');
  const amountIdx = col('amount');
  const accountIdx = col('account');
  const toAccountIdx = col('to account');
  const categoryIdx = col('category');
  const noteIdx = col('note');

  if (dateIdx < 0 || amountIdx < 0) throw Error('CSV must include Date/Time and Amount columns.');

  const accByName = new Map(accounts.map((a) => [a.name.trim().toLowerCase(), a.id]));
  const catByName = new Map(categories.map((c) => [`${c.kind}:${c.name.trim().toLowerCase()}`, c.id]));
  const fallbackAcc = accounts[0]?.id ?? '';
  const fallbackExp = categories.find((c) => c.kind === 'expense')?.id ?? '';
  const fallbackInc = categories.find((c) => c.kind === 'income')?.id ?? '';

  const entries: { data: Entry }[] = [];
  let skipped = 0;
  const warnings: string[] = [];

  for (const r of rows.slice(1)) {
    const rawAmt = (r[amountIdx] ?? '').replace(/[₹,\s']/g, '');
    const num = Number(rawAmt);
    if (!Number.isFinite(num) || num === 0) {
      skipped += 1;
      continue;
    }
    const rawType = (typeIdx >= 0 ? r[typeIdx] : '').trim().toLowerCase();
    const type: Entry['type'] = rawType.includes('transfer')
      ? 'transfer'
      : rawType.includes('income') || (!rawType && num > 0)
        ? 'income'
        : 'expense';

    const rawDate = (r[dateIdx] ?? '').trim().replace(/^'/, '');
    const rawTime = timeIdx >= 0 && timeIdx !== dateIdx ? (r[timeIdx] ?? '').trim() : '';
    const d = new Date(rawTime ? `${rawDate}T${rawTime}:00` : rawDate);
    if (Number.isNaN(d.getTime())) {
      skipped += 1;
      continue;
    }
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const accName = (accountIdx >= 0 ? r[accountIdx] : '').trim().replace(/^'/, '').toLowerCase();
    const accountId = accByName.get(accName) ?? fallbackAcc;
    const toAccName = (toAccountIdx >= 0 ? r[toAccountIdx] : '').trim().replace(/^'/, '').toLowerCase();
    const toAccountId = type === 'transfer' ? (accByName.get(toAccName) ?? null) : null;
    const catName = (categoryIdx >= 0 ? r[categoryIdx] : '').trim().replace(/^'/, '').toLowerCase();
    const categoryId =
      type === 'transfer'
        ? null
        : (catByName.get(`${type}:${catName}`) ?? (type === 'income' ? fallbackInc : fallbackExp));
    const note = (noteIdx >= 0 ? r[noteIdx] : '').trim().replace(/^'/, '').slice(0, 500);

    const candidate = {
      type,
      amountPaise: Math.round(Math.abs(num) * 100),
      monthKey,
      occurredAt: d.toISOString(),
      note,
      accountId,
      toAccountId,
      categoryId,
      recurringId: null,
      deletedAt: null,
    };
    const valid = models.transactions.safeParse(candidate);
    if (!valid.success) {
      skipped += 1;
      continue;
    }
    entries.push({ data: valid.data });
  }

  if (skipped > 0) warnings.push(`${skipped} rows skipped due to invalid format.`);
  return { source: 'csv', entries, skipped, warnings };
}

/** Saves parsed entries matching the active month while skipping duplicates. */
export function applyImportForActiveMonth(
  ledger: Pick<Ledger, 'cache' | 'save'>,
  preview: ImportPreview,
): { imported: number; skipped: number } {
  const existing = ledger.cache.list('transactions');
  const existingIds = new Set(existing.map((r) => r.id));
  const accountIds = new Set(ledger.cache.list('accounts').map((a) => a.id));
  const categoryIds = new Set(ledger.cache.list('categories').map((c) => c.id));
  const fingerprints = new Set(
    existing
      .filter((r) => !r.data.deletedAt)
      .map((r) => `${r.data.occurredAt}|${r.data.amountPaise}|${r.data.accountId}`),
  );

  let imported = 0;
  let skipped = 0;

  for (const item of preview.entries) {
    if (item.data.monthKey !== ledger.cache.period) {
      skipped += 1;
      continue;
    }
    if (
      !accountIds.has(item.data.accountId) ||
      (item.data.toAccountId && !accountIds.has(item.data.toAccountId)) ||
      (item.data.categoryId && !categoryIds.has(item.data.categoryId))
    ) {
      skipped += 1;
      continue;
    }
    const fp = `${item.data.occurredAt}|${item.data.amountPaise}|${item.data.accountId}`;
    if (
      (item.id && (existingIds.has(item.id) || ledger.cache.findTransaction?.(item.id))) ||
      fingerprints.has(fp)
    ) {
      skipped += 1;
      continue;
    }
    ledger.save('transactions', item.data, item.id);
    fingerprints.add(fp);
    imported += 1;
  }

  return { imported, skipped };
}
