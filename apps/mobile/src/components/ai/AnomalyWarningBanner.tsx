import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { ExpenseAnomalyWarning } from '../../services/ai/types';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Spacing, Typography } from '../../theme/tokens';

interface AnomalyWarningBannerProps {
  warnings: ExpenseAnomalyWarning[];
  onViewExpense?: (expenseId: string) => void;
}

export const AnomalyWarningBanner: React.FC<AnomalyWarningBannerProps> = ({
  warnings,
  onViewExpense,
}) => {
  const { isDark } = useTheme();

  if (!warnings || warnings.length === 0) return null;

  return (
    <View style={styles.container}>
      {warnings.map((w) => {
        const isAlert = w.severity === 'ALERT';
        const accent = isAlert ? '#DC2626' : '#D97706';
        const bg = isAlert
          ? isDark
            ? 'rgba(220, 38, 38, 0.16)'
            : '#FEF2F2'
          : isDark
          ? 'rgba(217, 119, 6, 0.16)'
          : '#FFFBEB';
        const border = isAlert
          ? isDark
            ? 'rgba(248, 113, 113, 0.45)'
            : '#FECACA'
          : isDark
          ? 'rgba(251, 191, 36, 0.45)'
          : '#FDE68A';
        const textColor = isAlert
          ? isDark
            ? '#FCA5A5'
            : '#991B1B'
          : isDark
          ? '#FCD34D'
          : '#92400E';

        return (
          <View key={w.id} style={[styles.card, { backgroundColor: bg, borderColor: border }]}>
            <View style={[styles.iconWrap, { backgroundColor: accent + '22' }]}>
              <Feather name={isAlert ? 'alert-octagon' : 'alert-triangle'} size={17} color={accent} />
            </View>
            <View style={styles.body}>
              <Text style={[styles.title, { color: textColor }]}>{w.title}</Text>
              <Text style={[styles.message, { color: textColor }]}>{w.message}</Text>
              {w.relatedExpenseId && onViewExpense ? (
                <TouchableOpacity
                  onPress={() => onViewExpense(w.relatedExpenseId!)}
                  style={styles.linkBtn}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.linkText, { color: accent }]}>View existing expense</Text>
                  <Feather name="arrow-right" size={12} color={accent} />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    padding: Spacing.sm + 2,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...Typography.caption,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  message: {
    ...Typography.caption,
    lineHeight: 17,
    opacity: 0.92,
  },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  linkText: {
    ...Typography.caption,
    fontWeight: '700',
  },
});
