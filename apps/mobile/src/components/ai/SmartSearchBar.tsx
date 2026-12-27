import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  buildSmartSearchAnswer,
  parseSmartSearchQuery,
} from '../../services/ai/SmartSearchService';
import { SmartSearchAnswer, SmartSearchQuery } from '../../services/ai/types';
import { api } from '../../services/api';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Spacing, Typography } from '../../theme/tokens';
import { formatCurrency } from '../../utils/finance';

interface SmartSearchResultRow {
  id: string;
  groupId: string;
  groupName: string;
  title: string;
  merchantName: string | null;
  amountPaise: number;
  currency: string;
  category: string;
  date: string;
  payerName: string;
}

interface SmartSearchBarProps {
  groups: Array<{ id: string; name: string; members?: Array<{ name?: string }> }>;
  defaultCurrency?: string;
  onPressExpense: (expenseId: string) => void;
}

const QUICK_PROMPTS = [
  'food over 500',
  'who paid for hotel?',
  'total spent this month',
  'transport last week',
];

export const SmartSearchBar: React.FC<SmartSearchBarProps> = ({
  groups,
  defaultCurrency = 'INR',
  onPressExpense,
}) => {
  const { colors, isDark } = useTheme();
  const [queryText, setQueryText] = useState('');
  const [searching, setSearching] = useState(false);
  const [parsed, setParsed] = useState<SmartSearchQuery | null>(null);
  const [results, setResults] = useState<SmartSearchResultRow[] | null>(null);
  const [answer, setAnswer] = useState<SmartSearchAnswer | null>(null);

  const knownGroupNames = useMemo(() => groups.map((g) => g.name).filter(Boolean), [groups]);
  const knownMemberNames = useMemo(() => {
    const names = new Set<string>();
    for (const g of groups) {
      for (const m of g.members || []) {
        if (m.name) names.add(m.name);
      }
    }
    return Array.from(names);
  }, [groups]);

  const runSearch = async (textToRun?: string) => {
    const raw = (textToRun ?? queryText).trim();
    if (!raw) {
      setParsed(null);
      setResults(null);
      setAnswer(null);
      return;
    }

    setSearching(true);
    try {
      const q = parseSmartSearchQuery(raw, knownGroupNames, knownMemberNames);
      setParsed(q);
      const rows = await api.searchExpensesSmart({
        categories: q.categories,
        minAmountPaise: q.minAmountPaise,
        maxAmountPaise: q.maxAmountPaise,
        groupNameHint: q.groupNameHint,
        payerNameHint: q.payerNameHint,
        dateFromIso: q.dateFromIso,
        dateToIso: q.dateToIso,
        keywords: q.keywords,
      });
      setResults(rows);
      setAnswer(
        buildSmartSearchAnswer(
          q,
          rows.map((r) => ({
            title: r.title,
            amountPaise: r.amountPaise,
            currency: r.currency || defaultCurrency,
            payerName: r.payerName,
          }))
        )
      );
    } catch (err) {
      console.warn('Smart search failed:', err);
    } finally {
      setSearching(false);
    }
  };

  const clearSearch = () => {
    setQueryText('');
    setParsed(null);
    setResults(null);
    setAnswer(null);
  };

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: isDark ? 'rgba(34, 46, 66, 0.72)' : colors.surface,
          borderColor: isDark ? 'rgba(148, 179, 222, 0.22)' : colors.borderLight,
        },
      ]}
    >
      <View style={styles.inputRow}>
        <Feather name="search" size={16} color={colors.primary} />
        <TextInput
          value={queryText}
          onChangeText={setQueryText}
          onSubmitEditing={() => runSearch()}
          returnKeyType="search"
          placeholder='Ask: "food over 500 last week"'
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text }]}
        />
        {queryText.length > 0 ? (
          <TouchableOpacity onPress={clearSearch} hitSlop={8}>
            <Feather name="x-circle" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          onPress={() => runSearch()}
          style={[styles.askBtn, { backgroundColor: colors.primary }]}
          activeOpacity={0.8}
        >
          {searching ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.askBtnText}>Ask</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Quick Prompt Chips when idle */}
      {results === null ? (
        <View style={styles.promptsRow}>
          {QUICK_PROMPTS.map((p) => (
            <TouchableOpacity
              key={p}
              onPress={() => {
                setQueryText(p);
                runSearch(p);
              }}
              style={[
                styles.promptChip,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.borderLight },
              ]}
            >
              <Text style={[styles.promptText, { color: colors.textSecondary }]}>{p}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      {/* Parsed Filter Chips */}
      {parsed && parsed.chips.length > 0 ? (
        <View style={styles.chipsRow}>
          {parsed.chips.map((c) => (
            <View
              key={c}
              style={[styles.filterChip, { backgroundColor: colors.primaryMuted }]}
            >
              <Text style={[styles.filterChipText, { color: colors.primary }]}>{c}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {/* Instant Answer Card */}
      {answer ? (
        <View
          style={[
            styles.answerCard,
            {
              backgroundColor: isDark ? 'rgba(99, 102, 241, 0.16)' : '#EEF2FF',
              borderColor: isDark ? 'rgba(129, 140, 248, 0.35)' : '#C7D2FE',
            },
          ]}
        >
          <Text style={[styles.answerHeadline, { color: colors.text }]}>{answer.headline}</Text>
          <Text style={[styles.answerDetail, { color: colors.textSecondary }]}>{answer.detail}</Text>
        </View>
      ) : null}

      {/* Matching Expense Results */}
      {results && results.length > 0 ? (
        <View style={styles.resultsList}>
          {results.slice(0, 6).map((row) => (
            <TouchableOpacity
              key={row.id}
              onPress={() => onPressExpense(row.id)}
              activeOpacity={0.75}
              style={[styles.resultRow, { borderTopColor: colors.borderLight }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.resultTitle, { color: colors.text }]} numberOfLines={1}>
                  {row.title}
                </Text>
                <Text style={[styles.resultMeta, { color: colors.textMuted }]} numberOfLines={1}>
                  {row.groupName} • Paid by {row.payerName} • {(row.date || '').slice(0, 10)}
                </Text>
              </View>
              <Text style={[styles.resultAmount, { color: colors.text }]}>
                {formatCurrency(row.amountPaise, row.currency)}
              </Text>
            </TouchableOpacity>
          ))}
          {results.length > 6 ? (
            <Text style={[styles.moreText, { color: colors.textMuted }]}>
              Showing top 6 of {results.length} matches
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.sm,
    gap: Spacing.xs + 2,
    marginBottom: Spacing.md,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  input: {
    flex: 1,
    ...Typography.body,
    paddingVertical: 6,
  },
  askBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.md,
    minWidth: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  promptsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  promptChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  promptText: {
    fontSize: 11,
    fontWeight: '600',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  filterChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  answerCard: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.sm,
    gap: 2,
  },
  answerHeadline: {
    ...Typography.body,
    fontWeight: '800',
  },
  answerDetail: {
    ...Typography.caption,
  },
  resultsList: {
    marginTop: 2,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  resultTitle: {
    ...Typography.body,
    fontWeight: '600',
  },
  resultMeta: {
    fontSize: 11,
  },
  resultAmount: {
    ...Typography.body,
    fontWeight: '800',
  },
  moreText: {
    fontSize: 11,
    textAlign: 'center',
    paddingTop: 6,
  },
});
