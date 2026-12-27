import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { CapturedTransactionRow } from '../../services/ai/types';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Spacing, Typography } from '../../theme/tokens';
import { formatCurrency } from '../../utils/finance';

interface PendingUpiCaptureCardProps {
  transactions: CapturedTransactionRow[];
  currency?: string;
  onAdd: (txn: CapturedTransactionRow) => void;
  onDismiss: (txn: CapturedTransactionRow) => void;
}

export const PendingUpiCaptureCard: React.FC<PendingUpiCaptureCardProps> = ({
  transactions,
  currency = 'INR',
  onAdd,
  onDismiss,
}) => {
  const { colors, isDark } = useTheme();

  if (!transactions || transactions.length === 0) return null;

  const latest = transactions[0];
  const merchantLabel = latest.merchant || latest.payment_app || 'UPI payment';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: isDark ? 'rgba(14, 116, 144, 0.22)' : '#ECFEFF',
          borderColor: isDark ? 'rgba(34, 211, 238, 0.35)' : '#A5F3FC',
        },
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.iconWrap}>
          <MaterialCommunityIcons name="bell-ring-outline" size={18} color="#0891B2" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrow, { color: '#0891B2' }]}>
            ON-DEVICE UPI CAPTURE{transactions.length > 1 ? ` • ${transactions.length} PENDING` : ''}
          </Text>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
            Add {formatCurrency(latest.amount_paise, currency)} at {merchantLabel}?
          </Text>
          <Text style={[styles.meta, { color: colors.textMuted }]} numberOfLines={1}>
            Via {latest.payment_app}
            {latest.transaction_ref ? ` • Ref ${latest.transaction_ref}` : ''}
          </Text>
        </View>
      </View>

      <View style={styles.actionsRow}>
        <TouchableOpacity
          onPress={() => onDismiss(latest)}
          style={[styles.secondaryBtn, { borderColor: colors.border }]}
          activeOpacity={0.75}
        >
          <Feather name="x" size={14} color={colors.textMuted} />
          <Text style={[styles.secondaryText, { color: colors.textSecondary }]}>Dismiss</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => onAdd(latest)}
          style={styles.primaryBtn}
          activeOpacity={0.85}
        >
          <Feather name="plus-circle" size={14} color="#FFFFFF" />
          <Text style={styles.primaryText}>Add to Group</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.sm + 2,
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(8, 145, 178, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  title: {
    ...Typography.body,
    fontWeight: '800',
  },
  meta: {
    fontSize: 11,
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.xs + 2,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  secondaryText: {
    fontSize: 12,
    fontWeight: '700',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.md,
    backgroundColor: '#0891B2',
  },
  primaryText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
