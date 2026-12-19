import type { Entry } from './model';

export type TagRow = { id: string; data: Entry };

export type TagSummary = {
  tag: string;
  expensePaise: number;
  incomePaise: number;
  netPaise: number;
  count: number;
  firstDate: string;
  lastDate: string;
  topCategories: { name: string; amountPaise: number }[];
  entries: TagRow[];
};

const TAG_RE = /(?:^|\s)#([a-zA-Z][a-zA-Z0-9_-]{1,31})\b/g;

/** Extracts normalized, deduplicated `#tags` from a transaction note (e.g. `#goa`, `#reimbursable`). */
export function extractTags(note: string): string[] {
  if (!note || !note.includes('#')) return [];
  const found = new Set<string>();
  for (const match of note.matchAll(TAG_RE)) {
    found.add(match[1].toLowerCase());
  }
  return [...found];
}

/** Groups non-deleted transactions by `#tag` for Trip / Event / Reimbursable tracking. */
export function summarizeTags(
  rows: readonly TagRow[],
  categoryName: (id: string | null) => string,
): TagSummary[] {
  const buckets = new Map<
    string,
    {
      expensePaise: number;
      incomePaise: number;
      count: number;
      firstDate: string;
      lastDate: string;
      cats: Map<string, number>;
      entries: TagRow[];
    }
  >();

  for (const row of rows) {
    const t = row.data;
    if (t.deletedAt) continue;
    const tags = extractTags(t.note);
    if (tags.length === 0) continue;
    const cat = categoryName(t.categoryId);
    for (const tag of tags) {
      let b = buckets.get(tag);
      if (!b) {
        b = {
          expensePaise: 0,
          incomePaise: 0,
          count: 0,
          firstDate: t.occurredAt,
          lastDate: t.occurredAt,
          cats: new Map(),
          entries: [],
        };
        buckets.set(tag, b);
      }
      b.count += 1;
      b.entries.push(row);
      if (t.occurredAt < b.firstDate) b.firstDate = t.occurredAt;
      if (t.occurredAt > b.lastDate) b.lastDate = t.occurredAt;
      if (t.type === 'expense') {
        b.expensePaise += t.amountPaise;
        b.cats.set(cat, (b.cats.get(cat) ?? 0) + t.amountPaise);
      } else if (t.type === 'income') {
        b.incomePaise += t.amountPaise;
      }
    }
  }

  return [...buckets.entries()]
    .map(([tag, b]) => ({
      tag,
      expensePaise: b.expensePaise,
      incomePaise: b.incomePaise,
      netPaise: b.expensePaise - b.incomePaise,
      count: b.count,
      firstDate: b.firstDate,
      lastDate: b.lastDate,
      topCategories: [...b.cats.entries()]
        .map(([name, amountPaise]) => ({ name, amountPaise }))
        .sort((a, b) => b.amountPaise - a.amountPaise)
        .slice(0, 4),
      entries: b.entries.sort((a, b) => b.data.occurredAt.localeCompare(a.data.occurredAt)),
    }))
    .sort((a, b) => b.expensePaise - a.expensePaise || b.count - a.count);
}
