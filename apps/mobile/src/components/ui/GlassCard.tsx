import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Shadows } from '../../theme/tokens';

interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: 'subtle' | 'medium' | 'strong';
  borderRadius?: number;
}

/**
 * Cross-platform Glassmorphism surface:
 * - Web: real CSS backdrop-filter blur + saturation.
 * - Android/iOS: translucent frosted layer + top specular highlight + soft depth shadow.
 */
export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  style,
  intensity = 'medium',
  borderRadius = Radius.lg,
}) => {
  const { isDark } = useTheme();

  const alpha =
    intensity === 'subtle'
      ? isDark
        ? 0.52
        : 0.65
      : intensity === 'strong'
      ? isDark
        ? 0.78
        : 0.88
      : isDark
      ? 0.64
      : 0.76;

  const bg = isDark
    ? `rgba(34, 46, 66, ${alpha})`
    : `rgba(255, 255, 255, ${alpha})`;

  const borderColor = isDark
    ? 'rgba(148, 179, 222, 0.18)'
    : 'rgba(15, 23, 42, 0.08)';

  const topHighlight = isDark
    ? 'rgba(255, 255, 255, 0.22)'
    : 'rgba(255, 255, 255, 0.9)';

  const webBlur =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(18px) saturate(160%)',
          WebkitBackdropFilter: 'blur(18px) saturate(160%)',
        } as any)
      : {};

  return (
    <View
      style={[
        styles.glass,
        {
          backgroundColor: bg,
          borderRadius,
          borderColor,
          borderTopColor: topHighlight,
        },
        webBlur,
        style,
      ]}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  glass: {
    borderWidth: 1,
    borderTopWidth: 1.25,
    overflow: 'hidden',
    ...Shadows.md,
  },
});
