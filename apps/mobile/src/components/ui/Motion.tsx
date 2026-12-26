import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

/**
 * Apple-inspired spring configuration:
 * crisp acceleration, zero harsh bounce, velvety settle.
 */
export const IOS_SPRING = {
  damping: 22,
  stiffness: 280,
  mass: 0.9,
  useNativeDriver: USE_NATIVE_DRIVER,
};

interface FadeSlideInProps {
  children: React.ReactNode;
  delay?: number;
  duration?: number;
  offsetY?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Smooth iOS-style entrance (fluid spring lift + soft fade + micro scale).
 */
export const FadeSlideIn: React.FC<FadeSlideInProps> = ({
  children,
  delay = 0,
  duration = 380,
  offsetY = 16,
  style,
}) => {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(offsetY)).current;
  const scale = useRef(new Animated.Value(0.985)).current;

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          ...IOS_SPRING,
        }),
        Animated.spring(scale, {
          toValue: 1,
          ...IOS_SPRING,
        }),
      ]).start();
    }, delay);
    return () => clearTimeout(timer);
  }, [delay, duration, opacity, scale, translateY]);

  return (
    <Animated.View
      style={[{ opacity, transform: [{ translateY }, { scale }] }, style]}
    >
      {children}
    </Animated.View>
  );
};

interface ScalePressableProps {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/**
 * iOS-style tactile spring press feedback (gentle scale + subtle opacity dip).
 */
export const ScalePressable: React.FC<ScalePressableProps> = ({
  children,
  onPress,
  disabled,
  scaleTo = 0.96,
  style,
  containerStyle,
  accessibilityLabel,
}) => {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: scaleTo,
        damping: 18,
        stiffness: 380,
        mass: 0.7,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(opacity, {
        toValue: 0.88,
        duration: 110,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  };

  const handlePressOut = () => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        ...IOS_SPRING,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 160,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={containerStyle}
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View style={[{ opacity, transform: [{ scale }] }, style]}>
        {children}
      </Animated.View>
    </Pressable>
  );
};

interface PulseDotProps {
  color: string;
  size?: number;
}

/**
 * Subtle breathing live status dot (e.g., SQLite Ready indicator).
 */
export const PulseDot: React.FC<PulseDotProps> = ({ color, size = 7 }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(scale, {
            toValue: 1.35,
            duration: 900,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(opacity, {
            toValue: 0.55,
            duration: 900,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]),
        Animated.parallel([
          Animated.timing(scale, {
            toValue: 1,
            duration: 900,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(opacity, {
            toValue: 1,
            duration: 900,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, scale]);

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity,
        transform: [{ scale }],
      }}
    />
  );
};

interface AnimatedCounterProps {
  value: number;
  formatter: (val: number) => string;
  duration?: number;
  style?: StyleProp<any>;
  numberOfLines?: number;
}

/**
 * Smooth ease-out count-up number animation (like Revolut / Apple Cash balances).
 */
export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  formatter,
  duration = 550,
  style,
  numberOfLines,
}) => {
  const [display, setDisplay] = React.useState(value);
  const prevValueRef = useRef(value);

  useEffect(() => {
    const from = prevValueRef.current;
    const to = value;
    prevValueRef.current = value;

    if (from === to) {
      setDisplay(to);
      return;
    }

    const startTime = Date.now();
    let rafId = 0;

    const tick = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(from + (to - from) * eased);
      setDisplay(current);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(to);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, duration]);

  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {formatter(display)}
    </Text>
  );
};

interface ShimmerGlowProps {
  intervalMs?: number;
  durationMs?: number;
}

/**
 * Subtle metallic diagonal sheen sweep over hero gradient cards.
 */
export const ShimmerGlow: React.FC<ShimmerGlowProps> = ({
  intervalMs = 5200,
  durationMs = 1100,
}) => {
  const translateX = useRef(new Animated.Value(-260)).current;

  useEffect(() => {
    let active = true;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const runSweep = () => {
      if (!active) return;
      translateX.setValue(-260);
      Animated.timing(translateX, {
        toValue: 520,
        duration: durationMs,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start(() => {
        if (active) {
          timeoutId = setTimeout(runSweep, intervalMs);
        }
      });
    };

    timeoutId = setTimeout(runSweep, 900);
    return () => {
      active = false;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [translateX, intervalMs, durationMs]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        shimmerStyles.sweep,
        { transform: [{ translateX }, { skewX: '-22deg' }] },
      ]}
    >
      <LinearGradient
        colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.14)', 'rgba(255,255,255,0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={shimmerStyles.gradient}
      />
    </Animated.View>
  );
};

const shimmerStyles = StyleSheet.create({
  sweep: {
    position: 'absolute',
    top: -40,
    bottom: -40,
    width: 140,
  },
  gradient: {
    flex: 1,
  },
});

interface AnimatedProgressBarProps {
  percentage: number;
  color: string;
  trackColor: string;
  height?: number;
}

/**
 * Smoothly animated horizontal progress bar (works natively & on Web).
 */
export const AnimatedProgressBar: React.FC<AnimatedProgressBarProps> = ({
  percentage,
  color,
  trackColor,
  height = 6,
}) => {
  const clamped = Math.max(0, Math.min(100, percentage));
  const widthAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(widthAnim, {
      toValue: clamped,
      duration: 550,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [clamped, widthAnim]);

  const widthInterpolate = widthAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <View
      style={{
        height,
        borderRadius: height / 2,
        backgroundColor: trackColor,
        overflow: 'hidden',
      }}
    >
      <Animated.View
        style={{
          height: '100%',
          width: widthInterpolate,
          backgroundColor: color,
          borderRadius: height / 2,
        }}
      />
    </View>
  );
};
