import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import type { Ledger } from './ledger';
import { localDate, type Data, type Entry } from './model';
import { isAccountProtected } from './spendable';

export type ExportFormat = 'csv' | 'report' | 'json';
export type ExportRange = 'month' | 'quarter' | 'all';
export type Names = { accounts?: Record<string, string>; categories?: Record<string, string> };
type Row = { id: string; data: Entry };

const TYPE_LABEL: Record<string, string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
};
const pad = (n: number) => String(n).padStart(2, '0');

/** Start of the range as a local Date, or null for "all time". */
export function rangeStart(range: ExportRange, now = new Date()) {
  if (range === 'all') return null;
  return new Date(now.getFullYear(), now.getMonth() - (range === 'quarter' ? 2 : 0), 1);
}
export function filterRange(rows: Row[], range: ExportRange, now = new Date()) {
  const start = rangeStart(range, now);
  const end =
    range === 'all' ? null : new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  return rows.filter((r) => {
    if (r.data.deletedAt) return false;
    if (!start || !end) return true;
    const t = new Date(r.data.occurredAt).getTime();
    return t >= start.getTime() && t <= end.getTime();
  });
}
/** Paise → "1234.50" without float math. */
export function rupees(paise: number) {
  const abs = Math.abs(Math.trunc(paise));
  return `${paise < 0 ? '-' : ''}${Math.floor(abs / 100)}.${pad(abs % 100)}`;
}
function friendlyDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: iso, time: '' };
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

/** Spreadsheet-friendly CSV: readable names, rupees, local date/time, newest first. */
export function csvText(rows: Row[], names: Names = {}) {
  const quote = (cell: unknown) => {
    // Collapse embedded line breaks so multi-line notes cannot inject formula rows.
    const text = String(cell ?? '').replace(/[\r\n]+/g, ' ');
    const safe = typeof cell === 'string' && /^\s*[=+@-]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const header = [
    'Date',
    'Time',
    'Type',
    'Amount (INR)',
    'Account',
    'To account',
    'Category',
    'Note',
    'linkedExpenseId',
  ];
  const body = rows
    .filter((r) => !r.data.deletedAt)
    .sort((a, b) => b.data.occurredAt.localeCompare(a.data.occurredAt))
    .map(({ data: t }) => {
      const when = friendlyDate(t.occurredAt);
      return [
        quote(when.date),
        quote(when.time),
        quote(TYPE_LABEL[t.type] ?? t.type),
        // Generated number (never user text), so it is safe to leave negative.
        `"${rupees(t.type === 'expense' ? -t.amountPaise : t.amountPaise)}"`,
        quote(names.accounts?.[t.accountId] ?? t.accountId),
        quote(t.toAccountId ? (names.accounts?.[t.toAccountId] ?? t.toAccountId) : ''),
        quote(t.categoryId ? (names.categories?.[t.categoryId] ?? t.categoryId) : ''),
        quote(t.note),
        quote(t.linkedExpenseId ?? ''),
      ].join(',');
    });
  // BOM makes Excel read ₹/UTF-8 text correctly.
  return '\ufeff' + [header.map(quote).join(','), ...body].join('\r\n');
}

export class SharingUnavailable extends Error {}

function names(ledger: Ledger): Names {
  const accounts = Object.fromEntries(ledger.cache.list('accounts').map((r) => [r.id, r.data.name]));
  const rawCats = new Map(ledger.cache.list('categories').map((r) => [r.id, r.data]));
  const categories: Record<string, string> = {};
  for (const [id, data] of rawCats) {
    let cur = id;
    const seen = new Set<string>();
    while (rawCats.get(cur)?.redirect && !seen.has(cur)) {
      seen.add(cur);
      cur = rawCats.get(cur)!.redirect!;
    }
    categories[id] = rawCats.get(cur)?.name ?? data.name;
  }
  return { accounts, categories };
}

/** Deletes any leftover plaintext export files in the cache directory (e.g. if killed mid-share). */
export function cleanupStaleExports() {
  try {
    const dir = new Directory(Paths.cache);
    if (!dir.exists) return;
    for (const entry of dir.list()) {
      if (entry instanceof File && /^Vaulta-.*\.(csv|json)$/i.test(entry.name)) {
        entry.delete();
      }
    }
  } catch {
    // Best-effort startup cleanup must never block the app.
  }
}

/** Complete Google-Sheets-ready multi-section CSV covering Accounts, Analysis, Budgets, Goals, Bills, IOUs & Transactions. */
export function fullReportCsv(
  data: {
    accounts: { id: string; data: Data<'accounts'> }[];
    categories: { id: string; data: Data<'categories'> }[];
    transactions: { id: string; data: Entry }[];
    budgets: { id: string; data: Data<'budgets'> }[];
    goals: { id: string; data: Data<'goals'> }[];
    recurring: { id: string; data: Data<'recurring'> }[];
    ious: { id: string; data: Data<'ious'> }[];
  },
  names: Names = {},
) {
  const quote = (cell: unknown) => {
    const text = String(cell ?? '').replace(/[\r\n]+/g, ' ');
    const safe = typeof cell === 'string' && /^\s*[=+@-]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const line = (cells: unknown[]) => cells.map(quote).join(',');

  const liveTxs = data.transactions.filter((r) => !r.data.deletedAt);
  const liveAccounts = data.accounts.filter((a) => !a.data.isArchived);
  const netWorth = liveAccounts.reduce((s, a) => s + a.data.balance, 0);
  const protectedCash = liveAccounts
    .filter((a) => isAccountProtected(a.data))
    .reduce((s, a) => s + a.data.balance, 0);
  const spendableCash = netWorth - protectedCash;
  const totalIncome = liveTxs
    .filter((r) => r.data.type === 'income')
    .reduce((s, r) => s + r.data.amountPaise, 0);
  const totalExpense = liveTxs
    .filter((r) => r.data.type === 'expense')
    .reduce((s, r) => s + r.data.amountPaise, 0);
  const pendingIous = data.ious
    .filter((r) => !r.data.deletedAt && r.data.status === 'pending')
    .reduce((s, r) => s + r.data.owedPaise, 0);

  const out: string[] = [];

  // 1. Executive Summary
  out.push(line(['=== VAULTA COMPLETE REPORT ===', `Generated ${localDate()}`]));
  out.push(line(['Metric', 'Amount (INR)']));
  out.push(line(['Net Worth', rupees(netWorth)]));
  out.push(line(['Spendable Cash', rupees(spendableCash)]));
  out.push(line(['Protected Cash', rupees(protectedCash)]));
  out.push(line(['Total Income', rupees(totalIncome)]));
  out.push(line(['Total Expense', rupees(totalExpense)]));
  out.push(line(['Net Cash Flow', rupees(totalIncome - totalExpense)]));
  out.push(line(['Pending IOUs (Owed to Me)', rupees(pendingIous)]));
  out.push('');

  // 2. Accounts & Balances
  out.push(line(['=== ACCOUNTS & BALANCES ===']));
  out.push(line(['Account', 'Type', 'Shielded', 'Opening Balance (INR)', 'Current Balance (INR)', 'Status']));
  for (const a of data.accounts) {
    out.push(
      line([
        a.data.name,
        a.data.type,
        isAccountProtected(a.data) ? 'Protected' : 'Spendable',
        rupees(a.data.openingBalance),
        rupees(a.data.balance),
        a.data.isArchived ? 'Archived' : 'Active',
      ]),
    );
  }
  out.push('');

  // 3. Category Analysis
  const catTotals = new Map<string, { kind: string; total: number; count: number }>();
  for (const { data: t } of liveTxs) {
    if (t.type === 'transfer' || !t.categoryId) continue;
    const catName = names.categories?.[t.categoryId] ?? t.categoryId;
    const key = `${t.type}:${catName}`;
    const cur = catTotals.get(key) ?? { kind: t.type, total: 0, count: 0 };
    cur.total += t.amountPaise;
    cur.count += 1;
    catTotals.set(key, cur);
  }
  out.push(line(['=== CATEGORY ANALYSIS ===']));
  out.push(line(['Category', 'Type', 'Total (INR)', 'Entries', 'Share %']));
  for (const [key, stat] of [...catTotals.entries()].sort((a, b) => b[1].total - a[1].total)) {
    const catName = key.slice(key.indexOf(':') + 1);
    const denom = stat.kind === 'income' ? totalIncome : totalExpense;
    const pct = denom > 0 ? Math.round((stat.total / denom) * 100) : 0;
    out.push(line([catName, stat.kind, rupees(stat.total), stat.count, `${pct}%`]));
  }
  out.push('');

  // 4. Monthly Budgets vs Actuals
  const spentByMonthCat = new Map<string, number>();
  for (const { data: t } of liveTxs) {
    if (t.type !== 'expense' || !t.categoryId) continue;
    const k = `${t.monthKey}_${t.categoryId}`;
    spentByMonthCat.set(k, (spentByMonthCat.get(k) ?? 0) + t.amountPaise);
  }
  out.push(line(['=== MONTHLY BUDGETS ===']));
  out.push(line(['Month', 'Category', 'Limit (INR)', 'Spent (INR)', 'Remaining (INR)', 'Used %']));
  for (const b of [...data.budgets].sort((a, b) => b.data.monthKey.localeCompare(a.data.monthKey))) {
    const spent = spentByMonthCat.get(`${b.data.monthKey}_${b.data.categoryId}`) ?? 0;
    const rem = b.data.limitPaise - spent;
    const pct = b.data.limitPaise > 0 ? Math.round((spent / b.data.limitPaise) * 100) : 0;
    out.push(
      line([
        b.data.monthKey,
        names.categories?.[b.data.categoryId] ?? b.data.categoryId,
        rupees(b.data.limitPaise),
        rupees(spent),
        rupees(rem),
        `${pct}%`,
      ]),
    );
  }
  out.push('');

  // 5. Savings Goals & Recurring Bills
  out.push(line(['=== SAVINGS GOALS ===']));
  out.push(line(['Goal', 'Saved (INR)', 'Target (INR)', 'Progress %', 'Target Date']));
  for (const g of data.goals) {
    const pct = g.data.targetPaise > 0 ? Math.round((g.data.savedPaise / g.data.targetPaise) * 100) : 0;
    out.push(line([g.data.title, rupees(g.data.savedPaise), rupees(g.data.targetPaise), `${pct}%`, g.data.targetDate ?? '']));
  }
  out.push('');

  out.push(line(['=== RECURRING BILLS ===']));
  out.push(line(['Title', 'Type', 'Frequency', 'Amount (INR)', 'Due Day', 'Last Paid Month', 'Active']));
  for (const r of data.recurring) {
    out.push(
      line([
        r.data.title,
        r.data.type,
        r.data.frequency ?? 'monthly',
        rupees(r.data.amountPaise),
        r.data.dayOfMonth,
        r.data.lastPaidMonth ?? '',
        r.data.isActive ? 'Yes' : 'No',
      ]),
    );
  }
  out.push('');

  // 6. IOUs
  out.push(line(['=== WHO OWES ME (IOUS) ===']));
  out.push(line(['Person', 'Status', 'Owed (INR)', 'Account', 'Note', 'Date']));
  for (const i of data.ious.filter((x) => !x.data.deletedAt)) {
    out.push(
      line([
        i.data.person,
        i.data.status,
        rupees(i.data.owedPaise),
        names.accounts?.[i.data.accountId] ?? i.data.accountId,
        i.data.note,
        i.data.createdAt.slice(0, 10),
      ]),
    );
  }
  out.push('');

  // 7. Full Transaction Log
  out.push(line(['=== TRANSACTIONS ===']));
  out.push(csvText(liveTxs, names).replace(/^\ufeff/, ''));

  return '\ufeff' + out.join('\r\n');
}

/** CSV honours the range; Full Report & JSON include all collections. Returns the number of rows exported. */
export async function exportLedger(
  ledger: Ledger,
  format: ExportFormat | boolean = 'csv',
  range: ExportRange = 'all',
) {
  const mode: ExportFormat = format === true ? 'csv' : format === false ? 'json' : format;
  if (!(await isAvailableAsync())) throw new SharingUnavailable();
  const data = await ledger.backup(mode === 'csv');
  const stamp = localDate();
  const ext = mode === 'json' ? 'json' : 'csv';
  const suffix = mode === 'csv' ? range : mode === 'report' ? 'full-report' : 'backup';
  const file = new File(Paths.cache, `Vaulta-${stamp}-${suffix}-${Date.now()}.${ext}`);
  const rows = mode === 'csv' ? filterRange(data.transactions, range) : data.transactions;
  const resolvedNames = names(ledger);
  try {
    file.create();
    const content =
      mode === 'csv'
        ? csvText(rows, resolvedNames)
        : mode === 'report'
          ? fullReportCsv(
              data as Parameters<typeof fullReportCsv>[0],
              resolvedNames,
            )
          : JSON.stringify({ schemaVersion: 1, ...data }, null, 2);
    file.write(content);
    await shareAsync(file.uri, {
      mimeType: mode === 'json' ? 'application/json' : 'text/csv',
      dialogTitle: mode === 'report' ? 'Export Vaulta Full Report' : 'Export Vaulta ledger',
      UTI: mode === 'json' ? 'public.json' : 'public.comma-separated-values-text',
    });
    return rows.length;
  } finally {
    if (file.exists) file.delete();
  }
}
