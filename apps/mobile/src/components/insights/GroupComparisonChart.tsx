import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../theme/tokens';
import { formatCurrency } from '../../utils/finance';

export interface GroupSpendDatum {
  id: string;
  name: string;
  type: string;
  amountPaise: number;
  count: number;
  budgetPaise?: number;
  currency: string;
}

interface GroupComparisonChartProps {
  groups: GroupSpendDatum[];
  onSelectGroup?: (groupId: string) => void;
}

const BAR_PALETTE = ['#7C3AED', '#2563EB', '#0D9488', '#EA580C', '#DB2777', '#16A34A'];

export const GroupComparisonChart: React.FC<GroupComparisonChartProps> = ({
  groups,
  onSelectGroup,
}) => {
  const { colors, isDark } = useTheme();
  const maxSpend = Math.max(...groups.map((g) => g.amountPaise), 0);

  if (groups.length === 0) return null;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.borderLight },
      ]}
    >
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: colors.text }]}>Spend by Group</Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>Tap to open</Text>
      </View>

      <View style={styles.list}>
        {groups.slice(0, 6).map((grp, idx) => {
          const pct = maxSpend > 0 ? Math.max((grp.amountPaise / maxSpend) * 100, grp.amountPaise > 0 ? 4 : 0) : 0;
          const barColor = BAR_PALETTE[idx % BAR_PALETTE.length];
          const budgetPct =
            grp.budgetPaise && grp.budgetPaise > 0
              ? Math.round((grp.amountPaise / grp.budgetPaise) * 100)
              : null;

          return (
            <TouchableOpacity
              key={grp.id}
              activeOpacity={0.78}
              onPress={() => onSelectGroup?.(grp.id)}
              style={styles.row}
            >
              <View style={styles.topLine}>
                <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                  {grp.name}
                </Text>
                <Text style={[styles.amount, { color: colors.text }]}>
                  {formatCurrency(grp.amountPaise, grp.currency)}
                </Text>
              </View>

              <View
                style={[
                  styles.track,
                  { backgroundColor: isDark ? colors.surfaceElevated : colors.surfaceAlt },
                ]}
              >
                <View style={[styles.fill, { width: `${pct}%`, backgroundColor: barColor }]} />
              </View>

              <View style={styles.bottomLine}>
                <Text style={[styles.meta, { color: colors.textMuted }]}>
                  {grp.count} expense{grp.count === 1 ? '' : 's'}
                </Text>
                {budgetPct !== null && (
                  <Text
                    style={[
                      styles.meta,
                      {
                        fontWeight: '700',
                        color:
                          budgetPct > 100
                            ? colors.negative
                            : budgetPct >= 80
                            ? colors.warning
                            : colors.positive,
                      },
                    ]}
                  >
                    {budgetPct}% of budget
                  </Text>
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...Shadows.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  title: {
    ...Typography.h3,
  },
  subtitle: {
    ...Typography.tiny,
    fontWeight: '600',
  },
  list: {
    gap: Spacing.sm + 4,
  },
  row: {
    gap: 5,
  },
  topLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  name: {
    ...Typography.bodyBold,
    flex: 1,
  },
  amount: {
    ...Typography.bodyBold,
  },
  track: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 5,
  },
  bottomLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  meta: {
    ...Typography.tiny,
  },
});
