import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { ExpenseItem, ExpenseItemData } from '../common/ExpenseItem';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { EXPENSE_CATEGORIES } from '../../constants/categories';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../theme/tokens';

interface ExpensesTabProps {
  groupId: string;
  expenses: ExpenseItemData[];
  searchQuery: string;
  categoryFilter: string;
  onSearchChange: (q: string) => void;
  onCategoryChange: (cat: string) => void;
  onAddExpense: () => void;
  onOpenExport: () => void;
}

const FILTER_CHIPS = [
  { key: 'ALL', label: 'All' },
  ...EXPENSE_CATEGORIES.map((c) => ({ key: c.key, label: c.label })),
];

export const ExpensesTab: React.FC<ExpensesTabProps> = ({
  expenses,
  searchQuery,
  categoryFilter,
  onSearchChange,
  onCategoryChange,
  onAddExpense,
  onOpenExport,
}) => {
  const { colors } = useTheme();
  const query = searchQuery.trim().toLowerCase();

  const filteredExpenses = expenses.filter((exp) => {
    const matchesCategory = categoryFilter === 'ALL' || exp.category === categoryFilter;
    const matchesQuery =
      !query ||
      (exp.title || '').toLowerCase().includes(query) ||
      (exp.payerName || '').toLowerCase().includes(query) ||
      ((exp as any).notes || '').toLowerCase().includes(query);
    return matchesCategory && matchesQuery;
  });

  return (
    <View style={styles.tabContent}>
      <View style={styles.headerActionRow}>
        <Text style={[styles.subheading, { color: colors.textMuted }]}>
          {filteredExpenses.length} of {expenses.length} expense{expenses.length === 1 ? '' : 's'}
        </Text>
        <View style={{ flexDirection: 'row', gap: Spacing.xs }}>
          <Button
            title="Excel"
            size="sm"
            variant="outline"
            leftIcon={<MaterialCommunityIcons name="file-excel" size={14} color="#107C41" />}
            onPress={onOpenExport}
          />
          <Button
            title="Add Expense"
            size="sm"
            leftIcon={<Feather name="plus" size={14} color="#FFFFFF" />}
            onPress={onAddExpense}
          />
        </View>
      </View>

      {expenses.length > 0 && (
        <>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: colors.surface, borderColor: colors.borderLight },
            ]}
          >
            <Feather name="search" size={18} color={colors.textSubtle} />
            <TextInput
              value={searchQuery}
              onChangeText={onSearchChange}
              placeholder="Search expenses, payer, or notes..."
              placeholderTextColor={colors.placeholder}
              style={[styles.searchInput, { color: colors.text }]}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => onSearchChange('')}>
                <Feather name="x-circle" size={16} color={colors.textSubtle} />
              </TouchableOpacity>
            )}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: Spacing.sm }}
            contentContainerStyle={{ gap: Spacing.xs }}
          >
            {FILTER_CHIPS.map((chip) => {
              const active = categoryFilter === chip.key;
              return (
                <TouchableOpacity
                  key={chip.key}
                  onPress={() => onCategoryChange(chip.key)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? colors.primary : colors.surface,
                      borderColor: active ? colors.primary : colors.borderLight,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      {
                        fontWeight: active ? '700' : '600',
                        color: active ? '#FFFFFF' : colors.textSecondary,
                      },
                    ]}
                  >
                    {chip.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </>
      )}

      {filteredExpenses.length === 0 ? (
        <EmptyState
          icon="receipt"
          title={expenses.length === 0 ? 'No Expenses In This Group' : 'No Matching Expenses'}
          description={
            expenses.length === 0
              ? 'Split bills with friends, flatmates, or travel companions.'
              : 'Try clearing your search or category filter.'
          }
          actionTitle={expenses.length === 0 ? 'Add First Expense' : 'Clear Filters'}
          onAction={() => {
            if (expenses.length === 0) {
              onAddExpense();
            } else {
              onSearchChange('');
              onCategoryChange('ALL');
            }
          }}
        />
      ) : (
        <View
          style={[
            styles.cardList,
            { backgroundColor: colors.surface, borderColor: colors.borderLight },
          ]}
        >
          {filteredExpenses.map((exp) => (
            <ExpenseItem key={exp.id} expense={exp} />
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  tabContent: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
  },
  headerActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  subheading: {
    ...Typography.caption,
    fontWeight: '600',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 8,
    marginBottom: Spacing.sm,
    gap: Spacing.xs,
  },
  searchInput: {
    flex: 1,
    ...Typography.body,
    paddingVertical: 0,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: Typography.caption.fontSize,
  },
  cardList: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    ...Shadows.sm,
  },
});
