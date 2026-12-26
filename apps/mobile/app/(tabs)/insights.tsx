import React, { useCallback, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { ExportExcelModal } from '../../src/components/common/ExportExcelModal';
import {
  CategoryDistributionChart,
  CategorySlice,
} from '../../src/components/insights/CategoryDistributionChart';
import {
  GroupComparisonChart,
  GroupSpendDatum,
} from '../../src/components/insights/GroupComparisonChart';
import {
  SpendingTrendChart,
  TrendBarDatum,
} from '../../src/components/insights/SpendingTrendChart';
import { Avatar } from '../../src/components/ui/Avatar';
import { Button } from '../../src/components/ui/Button';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { Loading } from '../../src/components/ui/Loading';
import { AnimatedCounter, FadeSlideIn, ShimmerGlow } from '../../src/components/ui/Motion';
import { getExpenseCategoryMeta } from '../../src/constants/categories';
import { useAuth } from '../../src/context/AuthContext';
import { api } from '../../src/services/api';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../src/theme/tokens';
import { formatCurrency } from '../../src/utils/finance';

type RangeKey = '7D' | 'THIS_MONTH' | 'LAST_MONTH' | 'ALL';

const RANGE_OPTIONS: Array<{ key: RangeKey; label: string }> = [
  { key: '7D', label: '7 Days' },
  { key: 'THIS_MONTH', label: 'This Month' },
  { key: 'LAST_MONTH', label: 'Last Month' },
  { key: 'ALL', label: 'All Time' },
];

function isExpenseInRange(dateIso: string, range: RangeKey): boolean {
  if (range === 'ALL') return true;
  const d = new Date(dateIso);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();

  if (range === '7D') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - 6);
    return d >= start && d <= now;
  }

  if (range === 'THIS_MONTH') {
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }

  // LAST_MONTH
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return d.getMonth() === lastMonth.getMonth() && d.getFullYear() === lastMonth.getFullYear();
}

export default function InsightsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors, isDark } = useTheme();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [range, setRange] = useState<RangeKey>('ALL');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [selectedGroupForExport, setSelectedGroupForExport] = useState<any | null>(null);

  const baseCurrency = user?.currencyPref || 'INR';

  const loadInsights = useCallback(async () => {
    try {
      const [fetchedExpenses, fetchedGroups] = await Promise.all([
        api.getExpenses(),
        api.getGroups(),
      ]);
      setExpenses(fetchedExpenses || []);
      setGroups(fetchedGroups || []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadInsights();
    }, [loadInsights])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadInsights();
  };

  // Filtered expenses by date range + selected group
  const filteredExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      const matchGroup = groupFilter === 'ALL' || exp.groupId === groupFilter;
      const matchRange = isExpenseInRange(exp.date, range);
      return matchGroup && matchRange;
    });
  }, [expenses, groupFilter, range]);

  const activeCurrency = useMemo(() => {
    if (groupFilter !== 'ALL') {
      return groups.find((g) => g.id === groupFilter)?.currency || baseCurrency;
    }
    return baseCurrency;
  }, [groupFilter, groups, baseCurrency]);

  // Core KPIs
  const { totalSpentPaise, avgExpensePaise, highestExpense } = useMemo(() => {
    let total = 0;
    let highest: any = null;
    for (const exp of filteredExpenses) {
      const amt = exp.amountPaise || 0;
      total += amt;
      if (!highest || amt > (highest.amountPaise || 0)) {
        highest = exp;
      }
    }
    return {
      totalSpentPaise: total,
      avgExpensePaise: filteredExpenses.length > 0 ? Math.round(total / filteredExpenses.length) : 0,
      highestExpense: highest,
    };
  }, [filteredExpenses]);

  // Category distribution slices
  const categories: CategorySlice[] = useMemo(() => {
    const map: Record<string, { amountPaise: number; count: number }> = {};
    for (const exp of filteredExpenses) {
      const key = exp.category || 'OTHER';
      if (!map[key]) map[key] = { amountPaise: 0, count: 0 };
      map[key].amountPaise += exp.amountPaise || 0;
      map[key].count += 1;
    }
    return Object.entries(map)
      .map(([key, stat]) => {
        const meta = getExpenseCategoryMeta(key);
        return {
          category: key,
          label: meta.fullLabel,
          amountPaise: stat.amountPaise,
          count: stat.count,
          percentage:
            totalSpentPaise > 0 ? Math.round((stat.amountPaise / totalSpentPaise) * 100) : 0,
          color: meta.color,
          icon: meta.icon,
        };
      })
      .sort((a, b) => b.amountPaise - a.amountPaise);
  }, [filteredExpenses, totalSpentPaise]);

  // Trend bar chart data (7 daily bars for 7D, 4 weekly buckets for months, last 6 months for ALL)
  const trendData: { title: string; subtitle: string; bars: TrendBarDatum[] } = useMemo(() => {
    const now = new Date();

    if (range === '7D') {
      const bars: TrendBarDatum[] = [];
      for (let i = 6; i >= 0; i--) {
        const day = new Date(now);
        day.setHours(0, 0, 0, 0);
        day.setDate(day.getDate() - i);
        const dayKey = day.toISOString().split('T')[0];
        const matching = filteredExpenses.filter(
          (e) => (e.date || '').split('T')[0] === dayKey
        );
        bars.push({
          key: dayKey,
          label: day.toLocaleDateString('en-IN', { weekday: 'short' }).slice(0, 3),
          subLabel: day.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
          amountPaise: matching.reduce((s, e) => s + (e.amountPaise || 0), 0),
          count: matching.length,
        });
      }
      return {
        title: 'Daily Spending',
        subtitle: 'Last 7 days • tap a bar for details',
        bars,
      };
    }

    if (range === 'THIS_MONTH' || range === 'LAST_MONTH') {
      const target =
        range === 'THIS_MONTH'
          ? new Date(now.getFullYear(), now.getMonth(), 1)
          : new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const monthLabel = target.toLocaleDateString('en-IN', { month: 'short' });
      const buckets = [
        { key: 'W1', label: 'W1', subLabel: `1–7 ${monthLabel}`, min: 1, max: 7 },
        { key: 'W2', label: 'W2', subLabel: `8–14 ${monthLabel}`, min: 8, max: 14 },
        { key: 'W3', label: 'W3', subLabel: `15–21 ${monthLabel}`, min: 15, max: 21 },
        { key: 'W4', label: 'W4', subLabel: `22+ ${monthLabel}`, min: 22, max: 31 },
      ];
      return {
        title: 'Weekly Spending',
        subtitle: `${target.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })} • tap a bar`,
        bars: buckets.map((b) => {
          const matching = filteredExpenses.filter((e) => {
            const dom = new Date(e.date).getDate();
            return dom >= b.min && dom <= b.max;
          });
          return {
            key: b.key,
            label: b.label,
            subLabel: b.subLabel,
            amountPaise: matching.reduce((s, e) => s + (e.amountPaise || 0), 0),
            count: matching.length,
          };
        }),
      };
    }

    // ALL: last 6 months
    const bars: TrendBarDatum[] = [];
    for (let i = 5; i >= 0; i--) {
      const m = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
      const matching = filteredExpenses.filter((e) => {
        const d = new Date(e.date);
        return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth();
      });
      bars.push({
        key,
        label: m.toLocaleDateString('en-IN', { month: 'short' }),
        subLabel: m.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
        amountPaise: matching.reduce((s, e) => s + (e.amountPaise || 0), 0),
        count: matching.length,
      });
    }
    return {
      title: 'Monthly Spending Trend',
      subtitle: 'Last 6 months • tap a bar for details',
      bars,
    };
  }, [filteredExpenses, range]);

  // Spend by Group comparison
  const groupComparisonData: GroupSpendDatum[] = useMemo(() => {
    const byGroup: Record<string, { amountPaise: number; count: number }> = {};
    for (const exp of filteredExpenses) {
      if (!exp.groupId) continue;
      if (!byGroup[exp.groupId]) byGroup[exp.groupId] = { amountPaise: 0, count: 0 };
      byGroup[exp.groupId].amountPaise += exp.amountPaise || 0;
      byGroup[exp.groupId].count += 1;
    }

    return groups
      .filter((g) => groupFilter === 'ALL' || g.id === groupFilter)
      .map((g) => ({
        id: g.id,
        name: g.name,
        type: g.type,
        amountPaise: byGroup[g.id]?.amountPaise || 0,
        count: byGroup[g.id]?.count || 0,
        budgetPaise: g.budgetPaise || g.budget_paise || 0,
        currency: g.currency || baseCurrency,
      }))
      .sort((a, b) => b.amountPaise - a.amountPaise);
  }, [groups, filteredExpenses, groupFilter, baseCurrency]);

  // Top Payers leaderboard
  const topPayers = useMemo(() => {
    const map: Record<string, { name: string; amountPaise: number; count: number }> = {};
    for (const exp of filteredExpenses) {
      const id = exp.payerId || exp.payerName || 'unknown';
      const name = exp.payerName || 'Member';
      if (!map[id]) map[id] = { name, amountPaise: 0, count: 0 };
      map[id].amountPaise += exp.amountPaise || 0;
      map[id].count += 1;
    }
    return Object.entries(map)
      .map(([id, stat]) => ({
        id,
        ...stat,
        percentage:
          totalSpentPaise > 0 ? Math.round((stat.amountPaise / totalSpentPaise) * 100) : 0,
      }))
      .sort((a, b) => b.amountPaise - a.amountPaise)
      .slice(0, 5);
  }, [filteredExpenses, totalSpentPaise]);

  if (loading && !refreshing) {
    return <Loading fullScreen message="Crunching analytics..." />;
  }

  const topCategory = categories[0] || null;
  const activeRangeLabel = RANGE_OPTIONS.find((r) => r.key === range)?.label || 'All Time';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.borderLight,
          },
        ]}
      >
        <Text style={[styles.title, { color: colors.text }]}>Insights & Analytics</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Visual breakdown of your shared spending
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
      >
        {/* Date Range Chips */}
        <View style={styles.rangeRow}>
          {RANGE_OPTIONS.map((opt) => {
            const active = range === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                activeOpacity={0.8}
                onPress={() => setRange(opt.key)}
                style={[
                  styles.rangeChip,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.borderLight,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.rangeChipText,
                    { color: active ? '#FFFFFF' : colors.textSecondary },
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Group Filter Chips */}
        {groups.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.groupFilterScroll}
            contentContainerStyle={{ gap: Spacing.xs }}
          >
            <TouchableOpacity
              onPress={() => setGroupFilter('ALL')}
              style={[
                styles.groupChip,
                {
                  backgroundColor:
                    groupFilter === 'ALL' ? colors.primaryMuted : colors.surface,
                  borderColor:
                    groupFilter === 'ALL' ? colors.primary : colors.borderLight,
                },
              ]}
            >
              <Text
                style={[
                  styles.groupChipText,
                  { color: groupFilter === 'ALL' ? colors.primary : colors.textMuted },
                ]}
              >
                All Groups
              </Text>
            </TouchableOpacity>
            {groups.map((g) => {
              const active = groupFilter === g.id;
              return (
                <TouchableOpacity
                  key={g.id}
                  onPress={() => setGroupFilter(g.id)}
                  style={[
                    styles.groupChip,
                    {
                      backgroundColor: active ? colors.primaryMuted : colors.surface,
                      borderColor: active ? colors.primary : colors.borderLight,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.groupChipText,
                      { color: active ? colors.primary : colors.textMuted },
                    ]}
                    numberOfLines={1}
                  >
                    {g.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* Gradient Hero Card */}
        <FadeSlideIn delay={30}>
        <LinearGradient
          colors={colors.primaryGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroBanner, { overflow: 'hidden' }]}
        >
          <ShimmerGlow intervalMs={5800} />
          <View style={styles.heroTopRow}>
            <Text style={styles.heroEyebrow}>
              TOTAL SPENT • {activeRangeLabel.toUpperCase()}
            </Text>
            <View style={styles.heroCountBadge}>
              <Text style={styles.heroCountText}>
                {filteredExpenses.length} bill{filteredExpenses.length === 1 ? '' : 's'}
              </Text>
            </View>
          </View>

          <AnimatedCounter
            value={totalSpentPaise}
            formatter={(val) => formatCurrency(val, activeCurrency)}
            style={styles.heroTotal}
            numberOfLines={1}
          />

          <View style={styles.heroSubRow}>
            <Feather name="trending-up" size={14} color="rgba(255,255,255,0.9)" />
            <Text style={styles.heroSubText}>
              {groupFilter === 'ALL'
                ? `Across ${groups.length} group${groups.length === 1 ? '' : 's'}`
                : groups.find((g) => g.id === groupFilter)?.name || 'Selected group'}
            </Text>
          </View>
        </LinearGradient>
        </FadeSlideIn>

        {/* 3-Column Glass KPI Strip */}
        <FadeSlideIn delay={90} style={styles.kpiRow}>
          <GlassCard style={styles.kpiCard} borderRadius={Radius.md}>
            <Feather name="divide-circle" size={16} color={colors.primary} />
            <Text style={[styles.kpiValue, { color: colors.text }]} numberOfLines={1}>
              {formatCurrency(avgExpensePaise, activeCurrency)}
            </Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Avg / Bill</Text>
          </GlassCard>

          <GlassCard style={styles.kpiCard} borderRadius={Radius.md}>
            <Feather name="arrow-up-right" size={16} color={colors.coral} />
            <Text style={[styles.kpiValue, { color: colors.text }]} numberOfLines={1}>
              {formatCurrency(highestExpense?.amountPaise || 0, activeCurrency)}
            </Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]} numberOfLines={1}>
              {highestExpense?.title || 'Highest Bill'}
            </Text>
          </GlassCard>

          <GlassCard style={styles.kpiCard} borderRadius={Radius.md}>
            <MaterialCommunityIcons
              name={topCategory?.icon || 'tag-outline'}
              size={16}
              color={topCategory?.color || colors.textMuted}
            />
            <Text style={[styles.kpiValue, { color: colors.text }]} numberOfLines={1}>
              {topCategory ? `${topCategory.percentage}%` : '—'}
            </Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]} numberOfLines={1}>
              {topCategory ? topCategory.label.split(' ')[0] : 'Top Category'}
            </Text>
          </GlassCard>
        </FadeSlideIn>

        {/* Interactive Spending Trend Bar Chart */}
        <FadeSlideIn delay={150}>
          <SpendingTrendChart
            title={trendData.title}
            subtitle={trendData.subtitle}
            data={trendData.bars}
            currency={activeCurrency}
          />
        </FadeSlideIn>

        {/* Proportional Stacked Category Distribution + Ranked Rows */}
        <FadeSlideIn delay={210}>
          <CategoryDistributionChart categories={categories} currency={activeCurrency} />
        </FadeSlideIn>

        {/* Group Spending Comparison Bars */}
        {groupFilter === 'ALL' && (
          <FadeSlideIn delay={260}>
            <GroupComparisonChart
              groups={groupComparisonData}
              onSelectGroup={(groupId) => router.push(`/groups/${groupId}` as any)}
            />
          </FadeSlideIn>
        )}

        {/* Top Payers Leaderboard */}
        {topPayers.length > 0 && (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.borderLight },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>Top Contributors</Text>
              <Text style={[styles.cardSubtitle, { color: colors.textMuted }]}>Paid upfront</Text>
            </View>
            <View style={{ gap: Spacing.sm }}>
              {topPayers.map((payer, idx) => (
                <View key={payer.id} style={styles.payerRow}>
                  <Text style={[styles.payerRank, { color: idx === 0 ? colors.primary : colors.textMuted }]}>
                    #{idx + 1}
                  </Text>
                  <Avatar name={payer.name} size="sm" />
                  <View style={{ flex: 1, marginLeft: Spacing.sm }}>
                    <View style={styles.payerTopLine}>
                      <Text style={[styles.payerName, { color: colors.text }]} numberOfLines={1}>
                        {payer.name}
                      </Text>
                      <Text style={[styles.payerAmt, { color: colors.text }]}>
                        {formatCurrency(payer.amountPaise, activeCurrency)}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.payerTrack,
                        { backgroundColor: isDark ? colors.surfaceElevated : colors.surfaceAlt },
                      ]}
                    >
                      <View
                        style={[
                          styles.payerFill,
                          {
                            width: `${Math.max(payer.percentage, 3)}%`,
                            backgroundColor: idx === 0 ? colors.primary : colors.teal,
                          },
                        ]}
                      />
                    </View>
                    <Text style={[styles.payerMeta, { color: colors.textMuted }]}>
                      {payer.count} payment{payer.count === 1 ? '' : 's'} • {payer.percentage}% of total
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Group Excel Expense Reports Section */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.borderLight },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 4 }]}>
            Excel Expense Reports
          </Text>
          <Text style={[styles.exportDesc, { color: colors.textSecondary }]}>
            Export audit-ready 10-sheet .xlsx workbooks with executive summaries, ledgers, member balances, and zero-sum checks.
          </Text>
          <View style={{ gap: Spacing.sm, marginTop: Spacing.md }}>
            {groups.length === 0 ? (
              <Text style={[styles.exportDesc, { color: colors.textTertiary, textAlign: 'center' }]}>
                Create a group to export Excel reports.
              </Text>
            ) : (
              groups.map((g) => (
                <View
                  key={g.id}
                  style={[
                    styles.groupExportRow,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.borderLight },
                  ]}
                >
                  <View style={{ flex: 1, marginRight: Spacing.sm }}>
                    <Text style={[styles.groupExportName, { color: colors.text }]}>{g.name}</Text>
                    <Text style={[styles.groupExportMeta, { color: colors.textMuted }]}>
                      {(g.members || []).length} members •{' '}
                      {formatCurrency(g.totalSpentPaise || 0, g.currency)}
                    </Text>
                  </View>
                  <Button
                    title="Export"
                    size="sm"
                    variant="outline"
                    leftIcon={
                      <MaterialCommunityIcons name="file-excel" size={14} color="#107C41" />
                    }
                    onPress={() => setSelectedGroupForExport(g)}
                  />
                </View>
              ))
            )}
          </View>
        </View>

        {/* Financial Rule Card */}
        <View
          style={[
            styles.tipCard,
            {
              backgroundColor: isDark ? 'rgba(124, 58, 237, 0.15)' : '#F5F3FF',
              borderColor: isDark ? 'rgba(124, 58, 237, 0.3)' : '#DDD6FE',
            },
          ]}
        >
          <View
            style={[
              styles.tipIconCircle,
              { backgroundColor: isDark ? 'rgba(124, 58, 237, 0.3)' : '#EDE9FE' },
            ]}
          >
            <Feather name="shield" size={18} color={colors.primary} />
          </View>
          <View style={styles.tipTextCol}>
            <Text style={[styles.tipHeading, { color: isDark ? colors.primaryLight : colors.primaryDark }]}>
              Exact Paise Arithmetic
            </Text>
            <Text style={[styles.tipBody, { color: colors.textSecondary }]}>
              Every chart and balance is computed from integer minor units (paise) — zero floating-point drift.
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Advanced Excel Export Modal */}
      {selectedGroupForExport && (
        <ExportExcelModal
          visible={!!selectedGroupForExport}
          groupId={selectedGroupForExport.id}
          groupName={selectedGroupForExport.name}
          groupCurrency={selectedGroupForExport.currency}
          members={(selectedGroupForExport.members || []).map((m: any) => ({
            userId: m.userId || m.id,
            name: m.name,
          }))}
          onClose={() => setSelectedGroupForExport(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingTop: 54,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
  },
  title: {
    ...Typography.h1,
  },
  subtitle: {
    ...Typography.caption,
    marginTop: 2,
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: 110,
  },
  rangeRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: Spacing.sm,
  },
  rangeChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
  },
  rangeChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  groupFilterScroll: {
    marginBottom: Spacing.md,
  },
  groupChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    maxWidth: 160,
  },
  groupChipText: {
    ...Typography.caption,
    fontWeight: '600',
  },
  heroBanner: {
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    ...Shadows.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  heroEyebrow: {
    ...Typography.tiny,
    color: 'rgba(255, 255, 255, 0.85)',
    letterSpacing: 0.8,
  },
  heroCountBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  heroCountText: {
    ...Typography.tiny,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  heroTotal: {
    ...Typography.currencyHero,
    color: '#FFFFFF',
    marginBottom: Spacing.xs,
  },
  heroSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroSubText: {
    ...Typography.caption,
    color: 'rgba(255, 255, 255, 0.9)',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: Spacing.xs + 2,
    marginBottom: Spacing.md,
  },
  kpiCard: {
    flex: 1,
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.sm + 2,
    alignItems: 'flex-start',
    gap: 4,
    ...Shadows.sm,
  },
  kpiValue: {
    ...Typography.bodyBold,
    fontSize: 15,
  },
  kpiLabel: {
    ...Typography.tiny,
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...Shadows.sm,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: Spacing.md,
  },
  cardTitle: {
    ...Typography.h3,
  },
  cardSubtitle: {
    ...Typography.tiny,
    fontWeight: '600',
  },
  payerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  payerRank: {
    width: 24,
    ...Typography.caption,
    fontWeight: '800',
  },
  payerTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  payerName: {
    ...Typography.bodyBold,
    flex: 1,
    marginRight: Spacing.xs,
  },
  payerAmt: {
    ...Typography.bodyBold,
  },
  payerTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  payerFill: {
    height: '100%',
    borderRadius: 3,
  },
  payerMeta: {
    ...Typography.tiny,
    marginTop: 2,
  },
  exportDesc: {
    ...Typography.caption,
    lineHeight: 18,
  },
  groupExportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.sm + 2,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  groupExportName: {
    ...Typography.bodyBold,
    fontSize: 14,
  },
  groupExportMeta: {
    ...Typography.tiny,
    marginTop: 2,
  },
  tipCard: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    alignItems: 'center',
  },
  tipIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  tipTextCol: {
    flex: 1,
  },
  tipHeading: {
    ...Typography.bodyBold,
  },
  tipBody: {
    ...Typography.caption,
    marginTop: 2,
  },
});
