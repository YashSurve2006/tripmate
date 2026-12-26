import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../theme/tokens';
import { formatCurrency } from '../../utils/finance';
import { AnimatedCounter, ShimmerGlow } from '../ui/Motion';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

interface BalanceSummaryCardProps {
  totalSpentPaise: number;
  youAreOwedPaise: number;
  youOwePaise: number;
  currency?: string;
  rangeLabel?: string;
}

export const BalanceSummaryCard: React.FC<BalanceSummaryCardProps> = ({
  totalSpentPaise,
  youAreOwedPaise,
  youOwePaise,
  currency = 'INR',
  rangeLabel = 'Total group spending',
}) => {
  const { isDark } = useTheme();
  const netPaise = youAreOwedPaise - youOwePaise;

  // Gently drifting glassmorphic ambient orbs
  const orb1Y = useRef(new Animated.Value(0)).current;
  const orb2X = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop1 = Animated.loop(
      Animated.sequence([
        Animated.timing(orb1Y, {
          toValue: 12,
          duration: 3600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(orb1Y, {
          toValue: 0,
          duration: 3600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );
    const loop2 = Animated.loop(
      Animated.sequence([
        Animated.timing(orb2X, {
          toValue: 14,
          duration: 4200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(orb2X, {
          toValue: 0,
          duration: 4200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );
    loop1.start();
    loop2.start();
    return () => {
      loop1.stop();
      loop2.stop();
    };
  }, [orb1Y, orb2X]);

  const gradientColors: readonly [string, string, string] = isDark
    ? ['#2563EB', '#3B5BDB', '#2B3A67']
    : ['#7C3AED', '#5B21B6', '#4338CA'];

  const glassWeb =
    Platform.OS === 'web'
      ? ({ backdropFilter: 'blur(12px) saturate(140%)' } as any)
      : {};

  return (
    <LinearGradient
      colors={gradientColors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.container}
    >
      {/* Animated drifting ambient orbs */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.orbTopRight,
          { transform: [{ translateY: orb1Y }] },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.orbBottomLeft,
          { transform: [{ translateX: orb2X }] },
        ]}
      />

      {/* Specular top glass rim + subtle metallic sweep */}
      <View style={styles.specularRim} pointerEvents="none" />
      <ShimmerGlow />

      {/* Top Row: Net Balance & Status Pill */}
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>TOTAL NET BALANCE</Text>
          <AnimatedCounter
            value={netPaise}
            formatter={(val) => formatCurrency(val, currency, { showSign: true })}
            style={styles.netAmount}
            numberOfLines={1}
          />
        </View>
        <View
          style={[
            styles.badge,
            glassWeb,
            {
              backgroundColor:
                netPaise > 0
                  ? 'rgba(16, 185, 129, 0.28)'
                  : netPaise < 0
                  ? 'rgba(244, 63, 94, 0.3)'
                  : 'rgba(255, 255, 255, 0.2)',
            },
          ]}
        >
          <Feather
            name={
              netPaise > 0
                ? 'arrow-up-right'
                : netPaise < 0
                ? 'arrow-down-left'
                : 'check-circle'
            }
            size={13}
            color="#FFFFFF"
          />
          <Text style={styles.badgeText}>
            {netPaise > 0
              ? 'Owed to you'
              : netPaise < 0
              ? 'You owe'
              : 'All Settled'}
          </Text>
        </View>
      </View>

      {/* Glassmorphic Split Cards */}
      <View style={styles.detailsRow}>
        <View style={[styles.detailBox, glassWeb]}>
          <View style={[styles.detailIconCircle, { backgroundColor: 'rgba(52, 211, 153, 0.25)' }]}>
            <MaterialCommunityIcons name="cash-plus" size={16} color="#6EE7B7" />
          </View>
          <Text style={styles.detailLabel}>YOU ARE OWED</Text>
          <Text style={styles.detailAmount} numberOfLines={1}>
            {formatCurrency(youAreOwedPaise, currency)}
          </Text>
        </View>

        <View style={[styles.detailBox, glassWeb]}>
          <View style={[styles.detailIconCircle, { backgroundColor: 'rgba(251, 113, 133, 0.25)' }]}>
            <MaterialCommunityIcons name="cash-minus" size={16} color="#FDA4AF" />
          </View>
          <Text style={styles.detailLabel}>YOU OWE</Text>
          <Text style={styles.detailAmount} numberOfLines={1}>
            {formatCurrency(youOwePaise, currency)}
          </Text>
        </View>
      </View>

      {/* Footer: Total Group Spend */}
      <View style={styles.footerRow}>
        <Text style={styles.footerLabel}>{rangeLabel}</Text>
        <AnimatedCounter
          value={totalSpentPaise}
          formatter={(val) => formatCurrency(val, currency)}
          style={styles.footerValue}
        />
      </View>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    ...Shadows.lg,
  },
  specularRim: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1.5,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
    borderRadius: 1,
  },
  orbTopRight: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    top: -60,
    right: -45,
    backgroundColor: 'rgba(147, 197, 253, 0.22)',
  },
  orbBottomLeft: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    bottom: -50,
    left: -35,
    backgroundColor: 'rgba(196, 181, 253, 0.16)',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  eyebrow: {
    ...Typography.tiny,
    color: 'rgba(255, 255, 255, 0.78)',
    letterSpacing: 1,
    marginBottom: 4,
  },
  netAmount: {
    ...Typography.currencyHero,
    color: '#FFFFFF',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  badgeText: {
    ...Typography.tiny,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  detailsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  detailBox: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    borderTopColor: 'rgba(255, 255, 255, 0.35)',
    padding: Spacing.sm + 4,
  },
  detailIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  detailLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: 'rgba(255, 255, 255, 0.76)',
  },
  detailAmount: {
    ...Typography.h3,
    color: '#FFFFFF',
    marginTop: 2,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Spacing.sm + 2,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.18)',
  },
  footerLabel: {
    ...Typography.caption,
    color: 'rgba(255, 255, 255, 0.82)',
  },
  footerValue: {
    ...Typography.bodyBold,
    color: '#FFFFFF',
  },
});
