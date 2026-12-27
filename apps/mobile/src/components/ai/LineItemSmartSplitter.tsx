import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  ITEM_TAG_META,
  calculateItemizedSplit,
} from '../../services/ai/ItemSmartSplitter';
import { ItemDietaryTag, SmartSplitItem } from '../../services/ai/types';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Spacing, Typography } from '../../theme/tokens';
import { formatCurrency } from '../../utils/finance';
import { SelectableMember } from '../scanner/MemberMultiSelector';

const TAG_ORDER: ItemDietaryTag[] = ['VEG', 'NON_VEG', 'DRINKS', 'DESSERT', 'SHARED'];

interface LineItemSmartSplitterProps {
  items: SmartSplitItem[];
  members: SelectableMember[];
  selectedMemberIds: string[];
  grandTotalPaise: number;
  taxPaise?: number;
  serviceChargePaise?: number;
  discountPaise?: number;
  currency: string;
  onChangeItems: (next: SmartSplitItem[]) => void;
}

export const LineItemSmartSplitter: React.FC<LineItemSmartSplitterProps> = ({
  items,
  members,
  selectedMemberIds,
  grandTotalPaise,
  taxPaise = 0,
  serviceChargePaise = 0,
  discountPaise = 0,
  currency,
  onChangeItems,
}) => {
  const { colors, isDark } = useTheme();

  const activeMembers = useMemo(
    () => members.filter((m) => selectedMemberIds.includes(m.userId)),
    [members, selectedMemberIds]
  );

  const memberNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) {
      map[m.userId] = m.name.split(' ')[0] || m.name;
    }
    return map;
  }, [members]);

  const splitResult = useMemo(
    () =>
      calculateItemizedSplit({
        items,
        memberIds: selectedMemberIds,
        grandTotalPaise,
        taxPaise,
        serviceChargePaise,
        discountPaise,
      }),
    [items, selectedMemberIds, grandTotalPaise, taxPaise, serviceChargePaise, discountPaise]
  );

  const cycleTag = (itemId: string) => {
    onChangeItems(
      items.map((item) => {
        if (item.id !== itemId) return item;
        const idx = TAG_ORDER.indexOf(item.tag);
        const nextTag = TAG_ORDER[(idx + 1) % TAG_ORDER.length];
        return { ...item, tag: nextTag };
      })
    );
  };

  const toggleMemberForItem = (itemId: string, userId: string) => {
    onChangeItems(
      items.map((item) => {
        if (item.id !== itemId) return item;
        const currentlyAssigned = item.assignedUserIds.filter((id) =>
          selectedMemberIds.includes(id)
        );
        const exists = currentlyAssigned.includes(userId);
        const nextAssigned = exists
          ? currentlyAssigned.filter((id) => id !== userId)
          : [...currentlyAssigned, userId];
        return { ...item, assignedUserIds: nextAssigned };
      })
    );
  };

  const assignItemToAll = (itemId: string) => {
    onChangeItems(
      items.map((item) =>
        item.id === itemId ? { ...item, assignedUserIds: [] } : item
      )
    );
  };

  if (items.length === 0) {
    return (
      <View
        style={[
          styles.emptyCard,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.borderLight },
        ]}
      >
        <Feather name="list" size={18} color={colors.textMuted} />
        <Text style={[styles.emptyText, { color: colors.textMuted }]}>
          No line items were detected on this receipt. Switch to Equal or Custom split.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.infoBanner,
          {
            backgroundColor: isDark ? 'rgba(99, 102, 241, 0.16)' : '#EEF2FF',
            borderColor: isDark ? 'rgba(129, 140, 248, 0.35)' : '#C7D2FE',
          },
        ]}
      >
        <Feather name="zap" size={14} color={colors.primary} />
        <Text style={[styles.infoText, { color: colors.textSecondary }]}>
          Tap a tag to switch Veg / Non-Veg / Drinks. Tap names to assign an item — GST, service
          charge & discount auto-prorate in exact paise.
        </Text>
      </View>

      {items.map((item) => {
        const meta = ITEM_TAG_META[item.tag];
        const validAssigned = item.assignedUserIds.filter((id) =>
          selectedMemberIds.includes(id)
        );
        const isSharedAll = validAssigned.length === 0;

        return (
          <View
            key={item.id}
            style={[
              styles.itemCard,
              { backgroundColor: colors.surface, borderColor: colors.borderLight },
            ]}
          >
            <View style={styles.itemTopRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={2}>
                  {item.quantity > 1 ? `${item.quantity}× ` : ''}
                  {item.name}
                </Text>
              </View>
              <Text style={[styles.itemPrice, { color: colors.text }]}>
                {formatCurrency(item.totalPricePaise, currency)}
              </Text>
            </View>

            <View style={styles.controlsRow}>
              <TouchableOpacity
                onPress={() => cycleTag(item.id)}
                activeOpacity={0.75}
                style={[
                  styles.tagPill,
                  { backgroundColor: isDark ? meta.bgDark : meta.bgLight },
                ]}
              >
                <View style={[styles.tagDot, { backgroundColor: meta.color }]} />
                <Text style={[styles.tagText, { color: meta.color }]}>{meta.label}</Text>
                <Feather name="refresh-cw" size={10} color={meta.color} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => assignItemToAll(item.id)}
                activeOpacity={0.75}
                style={[
                  styles.memberChip,
                  {
                    backgroundColor: isSharedAll ? colors.primary : colors.surfaceAlt,
                    borderColor: isSharedAll ? colors.primary : colors.borderLight,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.memberChipText,
                    { color: isSharedAll ? '#FFFFFF' : colors.textSecondary },
                  ]}
                >
                  All ({activeMembers.length})
                </Text>
              </TouchableOpacity>

              {activeMembers.map((m) => {
                const picked = validAssigned.includes(m.userId);
                return (
                  <TouchableOpacity
                    key={m.userId}
                    onPress={() => toggleMemberForItem(item.id, m.userId)}
                    activeOpacity={0.75}
                    style={[
                      styles.memberChip,
                      {
                        backgroundColor: picked ? colors.positive : colors.surfaceAlt,
                        borderColor: picked ? colors.positive : colors.borderLight,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.memberChipText,
                        { color: picked ? '#FFFFFF' : colors.textSecondary },
                      ]}
                    >
                      {memberNameMap[m.userId]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        );
      })}

      {/* Live Per-Member Proportional Breakdown */}
      <View
        style={[
          styles.summaryCard,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.borderLight },
        ]}
      >
        <View style={styles.summaryHeader}>
          <Text style={[styles.summaryTitle, { color: colors.text }]}>
            Live Itemized Breakdown
          </Text>
          <View
            style={[
              styles.exactPill,
              {
                backgroundColor: splitResult.isExactMatch
                  ? colors.positiveMuted
                  : 'rgba(217, 119, 6, 0.16)',
              },
            ]}
          >
            <Text
              style={[
                styles.exactPillText,
                { color: splitResult.isExactMatch ? colors.positiveText : '#D97706' },
              ]}
            >
              {splitResult.isExactMatch ? 'Exact Paise Match' : 'Adjusting'}
            </Text>
          </View>
        </View>

        {splitResult.shares.map((s) => (
          <View key={s.userId} style={styles.summaryRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.summaryMember, { color: colors.text }]}>
                {memberNameMap[s.userId] || s.userId}
              </Text>
              <Text style={[styles.summaryMeta, { color: colors.textMuted }]}>
                Items {formatCurrency(s.itemsSubtotalPaise, currency)}
                {s.taxSharePaise !== 0 ? ` • Tax ${formatCurrency(s.taxSharePaise, currency)}` : ''}
                {s.serviceChargeSharePaise !== 0
                  ? ` • Svc ${formatCurrency(s.serviceChargeSharePaise, currency)}`
                  : ''}
                {s.discountSharePaise !== 0
                  ? ` • Disc -${formatCurrency(Math.abs(s.discountSharePaise), currency)}`
                  : ''}
              </Text>
            </View>
            <Text style={[styles.summaryTotal, { color: colors.text }]}>
              {formatCurrency(s.totalPaise, currency)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: Spacing.sm,
  },
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  emptyText: {
    ...Typography.caption,
    flex: 1,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  infoText: {
    ...Typography.caption,
    flex: 1,
    lineHeight: 16,
  },
  itemCard: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.sm + 2,
    gap: Spacing.xs + 2,
  },
  itemTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  itemName: {
    ...Typography.body,
    fontWeight: '600',
  },
  itemPrice: {
    ...Typography.body,
    fontWeight: '800',
  },
  controlsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  tagDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '700',
  },
  memberChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  memberChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  summaryCard: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Spacing.sm + 2,
    gap: Spacing.xs + 2,
    marginTop: 2,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryTitle: {
    ...Typography.caption,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  exactPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  exactPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingTop: 4,
  },
  summaryMember: {
    ...Typography.body,
    fontWeight: '700',
  },
  summaryMeta: {
    fontSize: 11,
  },
  summaryTotal: {
    ...Typography.body,
    fontWeight: '800',
  },
});
