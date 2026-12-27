import React from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Spacing, Typography } from '../../theme/tokens';
import {
  calculateEqualSplit,
  formatCurrency,
  parseAmountToPaise,
  validateCustomSplit,
} from '../../utils/finance';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { SelectableMember } from './MemberMultiSelector';

interface ExpenseSplitPreviewProps {
  totalPaise: number;
  currency: string;
  members: SelectableMember[];
  selectedMemberIds: string[];
  splitMethod: 'EQUAL' | 'CUSTOM';
  customShares: Record<string, string>;
  onChangeSplitMethod: (method: 'EQUAL' | 'CUSTOM') => void;
  onChangeCustomShare: (userId: string, val: string) => void;
  onSplitEvenly: () => void;
  onResetCustom: () => void;
}

export const ExpenseSplitPreview: React.FC<ExpenseSplitPreviewProps> = ({
  totalPaise,
  currency,
  members,
  selectedMemberIds,
  splitMethod,
  customShares,
  onChangeSplitMethod,
  onChangeCustomShare,
  onSplitEvenly,
  onResetCustom,
}) => {
  const { colors } = useTheme();

  const selectedMembers = members.filter((m) => selectedMemberIds.includes(m.userId));
  const equalSplits =
    totalPaise > 0 && selectedMemberIds.length > 0
      ? calculateEqualSplit(totalPaise, selectedMemberIds)
      : [];

  const customSplitShares = selectedMembers.map((m) => ({
    userId: m.userId,
    amountPaise: parseAmountToPaise(customShares[m.userId] || '0'),
  }));
  const customValidation = validateCustomSplit(totalPaise, customSplitShares);

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderLight }]}>
      {/* Segmented Switch */}
      <View style={[styles.methodTabs, { backgroundColor: colors.surfaceAlt }]}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => onChangeSplitMethod('EQUAL')}
          style={[
            styles.methodTab,
            splitMethod === 'EQUAL' && {
              backgroundColor: colors.surface,
              borderColor: colors.borderLight,
              borderWidth: 1,
            },
          ]}
        >
          <MaterialCommunityIcons
            name="equal"
            size={16}
            color={splitMethod === 'EQUAL' ? colors.primary : colors.textMuted}
          />
          <Text
            style={[
              styles.methodText,
              {
                color: splitMethod === 'EQUAL' ? colors.primary : colors.textMuted,
                fontWeight: splitMethod === 'EQUAL' ? '700' : '500',
              },
            ]}
          >
            Equal Split
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => onChangeSplitMethod('CUSTOM')}
          style={[
            styles.methodTab,
            splitMethod === 'CUSTOM' && {
              backgroundColor: colors.surface,
              borderColor: colors.borderLight,
              borderWidth: 1,
            },
          ]}
        >
          <MaterialCommunityIcons
            name="calculator"
            size={16}
            color={splitMethod === 'CUSTOM' ? colors.primary : colors.textMuted}
          />
          <Text
            style={[
              styles.methodText,
              {
                color: splitMethod === 'CUSTOM' ? colors.primary : colors.textMuted,
                fontWeight: splitMethod === 'CUSTOM' ? '700' : '500',
              },
            ]}
          >
            Custom Amount
          </Text>
        </TouchableOpacity>
      </View>

      {selectedMembers.length === 0 ? (
        <Text style={[styles.emptyText, { color: colors.textMuted }]}>
          Select at least one member above to preview the split.
        </Text>
      ) : totalPaise <= 0 ? (
        <Text style={[styles.emptyText, { color: colors.textMuted }]}>
          Enter a valid total bill amount greater than ₹0 to calculate shares.
        </Text>
      ) : splitMethod === 'EQUAL' ? (
        <View style={styles.equalBox}>
          <View style={[styles.summaryBar, { backgroundColor: colors.surfaceAlt }]}>
            <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
              Split Count: <Text style={{ color: colors.text, fontWeight: '700' }}>{selectedMembers.length}</Text>
            </Text>
            <Text style={[styles.summaryText, { color: colors.primary, fontWeight: '700' }]}>
              Total: {formatCurrency(totalPaise, currency)}
            </Text>
          </View>

          {equalSplits.map((s) => {
            const member = members.find((m) => m.userId === s.userId);
            return (
              <View
                key={s.userId}
                style={[styles.shareRow, { borderBottomColor: colors.borderLight }]}
              >
                <Avatar name={member?.name || 'Member'} url={member?.avatarUrl} size="xs" />
                <Text style={[styles.memberName, { color: colors.text }]} numberOfLines={1}>
                  {member?.name || 'Member'}
                </Text>
                <Text style={[styles.shareAmount, { color: colors.text }]}>
                  {formatCurrency(s.amountPaise, currency)}
                </Text>
              </View>
            );
          })}
        </View>
      ) : (
        <View style={styles.customBox}>
          {/* Status & Quick Tools */}
          <View style={[styles.summaryBar, { backgroundColor: colors.surfaceAlt }]}>
            <Badge
              label={
                customValidation.status === 'BALANCED'
                  ? '✓ Balanced'
                  : customValidation.status === 'OVER_ALLOCATED'
                  ? `Over by ${formatCurrency(Math.abs(customValidation.remainingPaise), currency)}`
                  : `Left: ${formatCurrency(customValidation.remainingPaise, currency)}`
              }
              variant={
                customValidation.status === 'BALANCED'
                  ? 'positive'
                  : customValidation.status === 'OVER_ALLOCATED'
                  ? 'negative'
                  : 'warning'
              }
              size="sm"
            />
            <View style={styles.toolBtns}>
              <TouchableOpacity
                onPress={onSplitEvenly}
                style={[styles.toolBtn, { backgroundColor: colors.surface }]}
              >
                <Text style={[styles.toolBtnText, { color: colors.primary }]}>Evenly</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onResetCustom}
                style={[styles.toolBtn, { backgroundColor: colors.surface }]}
              >
                <Text style={[styles.toolBtnText, { color: colors.textMuted }]}>Reset</Text>
              </TouchableOpacity>
            </View>
          </View>

          {selectedMembers.map((m) => (
            <View
              key={m.userId}
              style={[styles.shareRow, { borderBottomColor: colors.borderLight }]}
            >
              <Avatar name={m.name} url={m.avatarUrl} size="xs" />
              <Text style={[styles.memberName, { color: colors.text }]} numberOfLines={1}>
                {m.name}
              </Text>
              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
                ]}
              >
                <Text style={[styles.prefix, { color: colors.textMuted }]}>
                  {currency === 'INR' ? '₹' : '$'}
                </Text>
                <TextInput
                  style={[styles.input, { color: colors.text }]}
                  value={customShares[m.userId] ?? ''}
                  onChangeText={(txt) => onChangeCustomShare(m.userId, txt)}
                  placeholder="0.00"
                  placeholderTextColor={colors.placeholder}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
          ))}

          <View style={styles.customFooter}>
            <Text style={[styles.footerLabel, { color: colors.textMuted }]}>
              Allocated: {formatCurrency(customValidation.allocatedPaise, currency)}
            </Text>
            <Text style={[styles.footerLabel, { color: colors.text, fontWeight: '700' }]}>
              Total: {formatCurrency(totalPaise, currency)}
            </Text>
          </View>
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
  },
  methodTabs: {
    flexDirection: 'row',
    borderRadius: Radius.md,
    padding: 3,
    marginBottom: Spacing.sm,
  },
  methodTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: Radius.sm,
  },
  methodText: {
    fontSize: 12.5,
  },
  emptyText: {
    ...Typography.caption,
    textAlign: 'center',
    paddingVertical: Spacing.sm,
  },
  equalBox: {},
  customBox: {},
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 8,
    borderRadius: Radius.sm,
    marginBottom: Spacing.xs,
  },
  summaryText: {
    ...Typography.caption,
  },
  shareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    gap: Spacing.sm,
    borderBottomWidth: 1,
  },
  memberName: {
    ...Typography.caption,
    fontWeight: '600',
    flex: 1,
  },
  shareAmount: {
    ...Typography.bodyBold,
    fontSize: 13.5,
  },
  toolBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  toolBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.sm,
  },
  toolBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 8,
    width: 108,
    height: 36,
  },
  prefix: {
    fontSize: 13,
    fontWeight: '700',
    marginRight: 4,
  },
  input: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    paddingVertical: 0,
  },
  customFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.sm,
  },
  footerLabel: {
    ...Typography.caption,
  },
});
