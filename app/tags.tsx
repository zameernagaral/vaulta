import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { BottomSheet } from '../src/components/BottomSheet';
import { AppCard, EmptyState } from '../src/components/kit';
import { Amount, Label, Row } from '../src/components/ui';
import { useLedger } from '../src/services/navigation';
import { entryView, money } from '../src/services/summary';
import { summarizeTags } from '../src/services/tags';
import { radius, type, useColors } from '../src/theme/tokens';

export default function TagsScreen() {
  const c = useColors();
  const ledger = useLedger();
  const s = useMemo(() => entryView(ledger.cache), [ledger.cache]);
  const allRows = ledger.cache.allTransactions?.() ?? s.records;
  const tags = useMemo(() => summarizeTags(allRows, s.category), [allRows, s.category]);
  const [selected, setSelected] = useState<string | null>(null);
  const active = tags.find((t) => t.tag === selected) ?? tags[0] ?? null;

  return (
    <BottomSheet title="Tags & Trips">
      {tags.length === 0 ? (
        <EmptyState
          title="No #tags yet"
          message="Add #goa, #diwali, or #reimbursable to any transaction note to auto-group trips and events."
          action={{
            label: 'Log a tagged expense',
            onPress: () => router.push({ pathname: '/quick-add', params: { upiNote: '#trip ' } }),
          }}
        />
      ) : (
        <View style={{ gap: 16 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {tags.map((item) => {
              const isSelected = active?.tag === item.tag;
              return (
                <Pressable
                  key={item.tag}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setSelected(item.tag)}
                  style={{
                    minHeight: 48,
                    paddingHorizontal: 14,
                    borderRadius: radius.card,
                    justifyContent: 'center',
                    backgroundColor: isSelected ? c.champagne : c.canvas,
                    borderWidth: 1,
                    borderColor: isSelected ? c.champagne : c.edge,
                  }}
                >
                  <Text
                    style={[
                      type.hint,
                      { color: isSelected ? c.canvas : c.ink, fontWeight: '700' },
                    ]}
                  >
                    #{item.tag} · {item.count}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {active && (
            <AppCard>
              <View style={{ gap: 10 }}>
                <Row>
                  <Label heading>#{active.tag}</Label>
                  <Amount value={active.expensePaise} />
                </Row>
                <Label small>
                  {active.count} {active.count === 1 ? 'entry' : 'entries'}
                  {active.incomePaise > 0 ? ` · ${money(active.incomePaise)} refunded/received` : ''}
                </Label>
                {active.topCategories.length > 0 && (
                  <View style={{ gap: 6, paddingTop: 4 }}>
                    {active.topCategories.map((cat) => (
                      <Row key={cat.name}>
                        <Label small>{cat.name}</Label>
                        <Amount value={cat.amountPaise} />
                      </Row>
                    ))}
                  </View>
                )}
              </View>
            </AppCard>
          )}

          {active && (
            <View style={{ gap: 8 }}>
              <Label small>Entries</Label>
              {active.entries.slice(0, 20).map((row) => (
                <Pressable
                  key={row.id}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/quick-add', params: { id: row.id } })}
                  style={{
                    minHeight: 48,
                    paddingVertical: 10,
                    borderBottomWidth: 1,
                    borderColor: c.edge,
                  }}
                >
                  <Row>
                    <View style={{ flex: 1 }}>
                      <Label>{row.data.note || s.category(row.data.categoryId)}</Label>
                      <Label small>
                        {s.category(row.data.categoryId)} · {row.data.occurredAt.slice(0, 10)}
                      </Label>
                    </View>
                    <Amount
                      value={row.data.type === 'expense' ? -row.data.amountPaise : row.data.amountPaise}
                    />
                  </Row>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      )}
    </BottomSheet>
  );
}
