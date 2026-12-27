import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../theme/tokens';
import { ScalePressable } from '../ui/Motion';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

interface BillScannerCardProps {
  onPress: () => void;
}

export const BillScannerCard: React.FC<BillScannerCardProps> = ({ onPress }) => {
  const { isDark } = useTheme();

  // Subtle vertical laser scan beam inside the scanner icon frame
  const scanY = useRef(new Animated.Value(0)).current;
  const glowOpacity = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const beamLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanY, {
          toValue: 30,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(scanY, {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowOpacity, {
          toValue: 0.75,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(glowOpacity, {
          toValue: 0.35,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );

    beamLoop.start();
    pulseLoop.start();
    return () => {
      beamLoop.stop();
      pulseLoop.stop();
    };
  }, [glowOpacity, scanY]);

  const gradientColors: readonly [string, string, string] = isDark
    ? ['#0F766E', '#0D9488', '#2563EB']
    : ['#4F46E5', '#6D28D9', '#0D9488'];

  return (
    <ScalePressable
      scaleTo={0.97}
      onPress={onPress}
      accessibilityLabel="Open Smart Bill Scanner"
      containerStyle={styles.wrapper}
    >
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.card}
      >
        {/* Subtle decorative ambient orb */}
        <Animated.View
          pointerEvents="none"
          style={[styles.ambientOrb, { opacity: glowOpacity }]}
        />

        {/* Animated Scanner Icon Frame */}
        <View style={styles.iconFrame}>
          <MaterialCommunityIcons name="receipt-text-outline" size={26} color="#FFFFFF" />
          <Animated.View
            pointerEvents="none"
            style={[styles.scanBeam, { transform: [{ translateY: scanY }] }]}
          />
          <View style={[styles.corner, styles.tl]} />
          <View style={[styles.corner, styles.tr]} />
          <View style={[styles.corner, styles.bl]} />
          <View style={[styles.corner, styles.br]} />
        </View>

        {/* Copy */}
        <View style={styles.textCol}>
          <View style={styles.titleRow}>
            <Text style={styles.heading}>Smart Bill Scanner</Text>
            <View style={styles.ocrBadge}>
              <Text style={styles.ocrBadgeText}>OCR</Text>
            </View>
          </View>
          <Text style={styles.subtitle}>
            Scan, extract and split expenses automatically
          </Text>
        </View>

        {/* Arrow Affordance */}
        <View style={styles.ctaCircle}>
          <Feather name="arrow-right" size={17} color="#FFFFFF" />
        </View>
      </LinearGradient>
    </ScalePressable>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: Spacing.md,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md + 2,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    ...Shadows.lg,
    gap: Spacing.sm + 4,
  },
  ambientOrb: {
    position: 'absolute',
    right: -35,
    top: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  iconFrame: {
    width: 52,
    height: 52,
    borderRadius: Radius.md,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  scanBeam: {
    position: 'absolute',
    top: 9,
    left: 6,
    right: 6,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#5EEAD4',
    shadowColor: '#5EEAD4',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 4,
  },
  corner: {
    position: 'absolute',
    width: 9,
    height: 9,
    borderColor: 'rgba(255, 255, 255, 0.9)',
  },
  tl: {
    top: 5,
    left: 5,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderTopLeftRadius: 3,
  },
  tr: {
    top: 5,
    right: 5,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderTopRightRadius: 3,
  },
  bl: {
    bottom: 5,
    left: 5,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    borderBottomLeftRadius: 3,
  },
  br: {
    bottom: 5,
    right: 5,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderBottomRightRadius: 3,
  },
  textCol: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heading: {
    ...Typography.h3,
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  ocrBadge: {
    backgroundColor: 'rgba(94, 234, 212, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(94, 234, 212, 0.55)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.full,
  },
  ocrBadgeText: {
    color: '#CCFBF1',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  subtitle: {
    ...Typography.caption,
    color: 'rgba(255, 255, 255, 0.88)',
    marginTop: 2,
    lineHeight: 17,
  },
  ctaCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
});
