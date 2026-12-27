import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { ConfidenceLevel } from '../../services/ocr/types';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Typography } from '../../theme/tokens';

interface OCRConfidenceIndicatorProps {
  level: ConfidenceLevel;
  score?: number;
  compact?: boolean;
  showPercent?: boolean;
}

export const OCRConfidenceIndicator: React.FC<OCRConfidenceIndicatorProps> = ({
  level,
  score,
  compact = false,
  showPercent = false,
}) => {
  const { colors, isDark } = useTheme();

  const meta = (() => {
    switch (level) {
      case 'HIGH':
        return {
          label: 'High',
          icon: 'check-circle' as const,
          fg: isDark ? '#6EE7B7' : '#047857',
          bg: isDark ? 'rgba(16, 185, 129, 0.2)' : '#D1FAE5',
          border: isDark ? 'rgba(52, 211, 153, 0.35)' : '#A7F3D0',
        };
      case 'MEDIUM':
        return {
          label: 'Verify',
          icon: 'alert-circle' as const,
          fg: isDark ? '#FDE68A' : '#B45309',
          bg: isDark ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7',
          border: isDark ? 'rgba(251, 191, 36, 0.35)' : '#FCD34D',
        };
      case 'LOW':
        return {
          label: 'Low',
          icon: 'alert-triangle' as const,
          fg: isDark ? '#FCA5A5' : '#B91C1C',
          bg: isDark ? 'rgba(239, 68, 68, 0.2)' : '#FEE2E2',
          border: isDark ? 'rgba(248, 113, 113, 0.35)' : '#FECACA',
        };
      case 'NOT_DETECTED':
      default:
        return {
          label: 'Not found',
          icon: 'minus-circle' as const,
          fg: colors.textMuted,
          bg: colors.surfaceAlt,
          border: colors.border,
        };
    }
  })();

  const percentText =
    showPercent && typeof score === 'number' && score > 0
      ? ` ${Math.round(score * 100)}%`
      : '';

  return (
    <View
      style={[
        styles.pill,
        compact && styles.pillCompact,
        { backgroundColor: meta.bg, borderColor: meta.border },
      ]}
    >
      <Feather name={meta.icon} size={compact ? 10 : 11} color={meta.fg} />
      <Text style={[styles.text, compact && styles.textCompact, { color: meta.fg }]}>
        {meta.label}
        {percentText}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  pillCompact: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    gap: 3,
  },
  text: {
    ...Typography.tiny,
    fontSize: 10,
    fontWeight: '700',
  },
  textCompact: {
    fontSize: 9,
  },
});
