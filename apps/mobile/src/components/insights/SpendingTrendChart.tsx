import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../theme/tokens';
import { formatCurrency } from '../../utils/finance';

export interface TrendBarDatum {
  key: string;
  label: string;
  subLabel?: string;
  amountPaise: number;
  count: number;
}

interface SpendingTrendChartProps {
  title: string;
  subtitle: string;
  data: TrendBarDatum[];
  currency: string;
}

const CHART_HEIGHT = 132;

function formatCompact(paise: number, currency: string): string {
  const value = paise / 100;
  const symbol = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '';
  if (value >= 100000) return `${symbol}${(value / 100000).toFixed(1)}L`;
  if (value >= 1000) return `${symbol}${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  return `${symbol}${Math.round(value)}`;
}

export const SpendingTrendChart: React.FC<SpendingTrendChartProps> = ({
  title,
  subtitle,
  data,
  currency,
}) => {
  const { colors, isDark } = useTheme();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const maxAmount = Math.max(...data.map((d) => d.amountPaise), 0);
  const selectedDatum = data.find((d) => d.key === selectedKey) || null;
  const totalAmount = data.reduce((sum, d) => sum + d.amountPaise, 0);

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.borderLight },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>{subtitle}</Text>
        </View>
        {selectedDatum ? (
          <View style={[styles.pill, { backgroundColor: colors.primaryMuted }]}>
            <Text style={[styles.pillText, { color: colors.primary }]}>
              {selectedDatum.subLabel || selectedDatum.label}: {formatCurrency(selectedDatum.amountPaise, currency)}
            </Text>
          </View>
        ) : (
          <View style={[styles.pill, { backgroundColor: colors.surfaceAlt }]}>
            <Text style={[styles.pillText, { color: colors.textSecondary }]}>
              {formatCompact(totalAmount, currency)} total
            </Text>
          </View>
        )}
      </View>

      {maxAmount <= 0 ? (
        <View style={styles.emptyBox}>
          <Text style={[styles.emptyText, { color: colors.textTertiary }]}>
            No spending activity in this period yet.
          </Text>
        </View>
      ) : (
        <View style={styles.chartWrap}>
          {/* Subtle Horizontal Gridlines */}
          <View style={styles.gridLayer} pointerEvents="none">
            {[0, 0.5, 1].map((ratio) => (
              <View
                key={ratio}
                style={[
                  styles.gridLine,
                  {
                    borderBottomColor: isDark
                      ? 'rgba(148, 163, 184, 0.14)'
                      : 'rgba(15, 23, 42, 0.06)',
                  },
                ]}
              >
                <Text style={[styles.gridLabel, { color: colors.textTertiary }]}>
                  {formatCompact(Math.round(maxAmount * (1 - ratio)), currency)}
                </Text>
              </View>
            ))}
          </View>

          {/* Bars */}
          <View style={styles.barsRow}>
            {data.map((item) => {
              const isSelected = selectedKey === item.key;
              const isPeak = item.amountPaise === maxAmount && maxAmount > 0;
              const barPct = maxAmount > 0 ? Math.max((item.amountPaise / maxAmount) * 100, item.amountPaise > 0 ? 6 : 0) : 0;

              return (
                <TouchableOpacity
                  key={item.key}
                  activeOpacity={0.8}
                  onPress={() => setSelectedKey(isSelected ? null : item.key)}
                  style={styles.barCol}
                >
                  <View style={styles.barTrack}>
                    {barPct > 0 ? (
                      <LinearGradient
                        colors={
                          isSelected
                            ? ['#F59E0B', '#D97706']
                            : isPeak
                            ? [colors.primary, colors.indigo]
                            : isDark
                            ? ['rgba(139, 92, 246, 0.65)', 'rgba(99, 102, 241, 0.45)']
                            : ['rgba(124, 58, 237, 0.72)', 'rgba(99, 102, 241, 0.5)']
                        }
                        start={{ x: 0, y: 0 }}
                        end={{ x: 0, y: 1 }}
                        style={[
                          styles.barFill,
                          {
                            height: `${barPct}%`,
                            borderColor: isSelected ? '#F59E0B' : 'transparent',
                            borderWidth: isSelected ? 1 : 0,
                          },
                        ]}
                      />
                    ) : (
                      <View
                        style={[
                          styles.zeroBar,
                          { backgroundColor: isDark ? 'rgba(148,163,184,0.18)' : '#E2E8F0' },
                        ]}
                      />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.barLabel,
                      {
                        color: isSelected
                          ? colors.primary
                          : isPeak
                          ? colors.text
                          : colors.textMuted,
                        fontWeight: isSelected || isPeak ? '700' : '500',
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {selectedDatum && (
        <View style={[styles.detailFooter, { backgroundColor: colors.surfaceAlt }]}>
          <Text style={[styles.detailText, { color: colors.textSecondary }]}>
            {selectedDatum.subLabel || selectedDatum.label} •{' '}
            <Text style={{ fontWeight: '700', color: colors.text }}>
              {selectedDatum.count} expense{selectedDatum.count === 1 ? '' : 's'}
            </Text>
          </Text>
          <Text style={[styles.detailAmount, { color: colors.primary }]}>
            {formatCurrency(selectedDatum.amountPaise, currency)}
          </Text>
        </View>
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
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  title: {
    ...Typography.h3,
  },
  subtitle: {
    ...Typography.tiny,
    marginTop: 2,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  pillText: {
    ...Typography.tiny,
    fontWeight: '700',
  },
  emptyBox: {
    height: CHART_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    ...Typography.caption,
  },
  chartWrap: {
    height: CHART_HEIGHT + 28,
    position: 'relative',
    justifyContent: 'flex-end',
  },
  gridLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: CHART_HEIGHT,
    justifyContent: 'space-between',
  },
  gridLine: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    paddingBottom: 2,
  },
  gridLabel: {
    fontSize: 9,
    fontWeight: '600',
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: CHART_HEIGHT + 26,
    paddingLeft: 32,
    gap: 6,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
  },
  barTrack: {
    width: '100%',
    maxWidth: 30,
    height: CHART_HEIGHT,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barFill: {
    width: '100%',
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  zeroBar: {
    width: '70%',
    height: 3,
    borderRadius: 2,
  },
  barLabel: {
    fontSize: 10,
    marginTop: 6,
  },
  detailFooter: {
    marginTop: Spacing.sm,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailText: {
    ...Typography.caption,
  },
  detailAmount: {
    ...Typography.bodyBold,
  },
});
