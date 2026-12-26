import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../theme/tokens';
import { formatCurrency } from '../../utils/finance';

export interface CategorySlice {
  category: string;
  label: string;
  amountPaise: number;
  count: number;
  percentage: number;
  color: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}

interface CategoryDistributionChartProps {
  categories: CategorySlice[];
  currency: string;
}

export const CategoryDistributionChart: React.FC<CategoryDistributionChartProps> = ({
  categories,
  currency,
}) => {
  const { colors, isDark } = useTheme();
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.borderLight },
      ]}
    >
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: colors.text }]}>Category Distribution</Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          {categories.length} categor{categories.length === 1 ? 'y' : 'ies'}
        </Text>
      </View>

      {categories.length === 0 ? (
        <Text style={[styles.emptyText, { color: colors.textTertiary }]}>
          No expenses recorded in this filter yet.
        </Text>
      ) : (
        <>
          {/* Multi-Segment Proportional Stacked Bar */}
          <View
            style={[
              styles.stackedTrack,
              { backgroundColor: isDark ? colors.surfaceElevated : colors.surfaceAlt },
            ]}
          >
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat.category;
              const isDimmed = selectedCategory !== null && !isSelected;
              return (
                <TouchableOpacity
                  key={cat.category}
                  activeOpacity={0.85}
                  onPress={() => setSelectedCategory(isSelected ? null : cat.category)}
                  style={[
                    styles.stackedSegment,
                    {
                      flex: Math.max(cat.percentage, 3),
                      backgroundColor: cat.color,
                      opacity: isDimmed ? 0.35 : 1,
                    },
                  ]}
                />
              );
            })}
          </View>

          {/* Compact Color Legend Pills */}
          <View style={styles.legendWrap}>
            {categories.slice(0, 6).map((cat) => {
              const isSelected = selectedCategory === cat.category;
              return (
                <TouchableOpacity
                  key={cat.category}
                  activeOpacity={0.75}
                  onPress={() => setSelectedCategory(isSelected ? null : cat.category)}
                  style={[
                    styles.legendPill,
                    {
                      backgroundColor: isSelected ? cat.color + '22' : colors.surfaceAlt,
                      borderColor: isSelected ? cat.color : 'transparent',
                    },
                  ]}
                >
                  <View style={[styles.legendDot, { backgroundColor: cat.color }]} />
                  <Text style={[styles.legendLabel, { color: colors.text }]} numberOfLines={1}>
                    {cat.label.split(' ')[0]}
                  </Text>
                  <Text style={[styles.legendPct, { color: colors.textMuted }]}>
                    {cat.percentage}%
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Detailed Ranked Rows */}
          <View style={styles.rowsList}>
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat.category;
              const isDimmed = selectedCategory !== null && !isSelected;
              return (
                <TouchableOpacity
                  key={cat.category}
                  activeOpacity={0.8}
                  onPress={() => setSelectedCategory(isSelected ? null : cat.category)}
                  style={[
                    styles.catRow,
                    {
                      opacity: isDimmed ? 0.45 : 1,
                      backgroundColor: isSelected ? cat.color + '10' : 'transparent',
                    },
                  ]}
                >
                  <View style={[styles.iconCircle, { backgroundColor: cat.color + '20' }]}>
                    <MaterialCommunityIcons name={cat.icon} size={18} color={cat.color} />
                  </View>

                  <View style={styles.catBody}>
                    <View style={styles.catTopLine}>
                      <Text style={[styles.catLabel, { color: colors.text }]}>{cat.label}</Text>
                      <Text style={[styles.catAmount, { color: colors.text }]}>
                        {formatCurrency(cat.amountPaise, currency)}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.barTrack,
                        { backgroundColor: isDark ? colors.surfaceElevated : colors.surfaceAlt },
                      ]}
                    >
                      <View
                        style={[
                          styles.barFill,
                          { width: `${Math.max(cat.percentage, 2)}%`, backgroundColor: cat.color },
                        ]}
                      />
                    </View>
                    <View style={styles.catBottomLine}>
                      <Text style={[styles.catMeta, { color: colors.textMuted }]}>
                        {cat.count} expense{cat.count === 1 ? '' : 's'}
                      </Text>
                      <Text style={[styles.catMeta, { color: cat.color, fontWeight: '700' }]}>
                        {cat.percentage}%
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </>
      )}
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
  emptyText: {
    ...Typography.caption,
    textAlign: 'center',
    paddingVertical: Spacing.md,
  },
  stackedTrack: {
    flexDirection: 'row',
    height: 16,
    borderRadius: Radius.full,
    overflow: 'hidden',
    gap: 2,
    marginBottom: Spacing.sm + 2,
  },
  stackedSegment: {
    height: '100%',
  },
  legendWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: Spacing.md,
  },
  legendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
    gap: 5,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  legendLabel: {
    ...Typography.tiny,
    fontWeight: '600',
  },
  legendPct: {
    ...Typography.tiny,
    fontWeight: '700',
  },
  rowsList: {
    gap: Spacing.xs,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: Radius.md,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm + 2,
  },
  catBody: {
    flex: 1,
  },
  catTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  catLabel: {
    ...Typography.bodyBold,
  },
  catAmount: {
    ...Typography.bodyBold,
  },
  barTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 3,
  },
  catBottomLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 3,
  },
  catMeta: {
    ...Typography.tiny,
  },
});
