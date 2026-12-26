import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../theme/tokens';

type ToastVariant = 'success' | 'info' | 'warning' | 'error';

interface ToastState {
  message: string;
  variant: ToastVariant;
  visible: boolean;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isDark, colors } = useTheme();
  const [toast, setToast] = useState<ToastState>({
    message: '',
    variant: 'success',
    visible: false,
  });

  const translateY = useRef(new Animated.Value(-80)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'success') => {
      if (hideTimer.current) clearTimeout(hideTimer.current);

      setToast({ message, variant, visible: true });
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          damping: 20,
          stiffness: 280,
          mass: 0.85,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start();

      hideTimer.current = setTimeout(() => {
        Animated.parallel([
          Animated.timing(translateY, {
            toValue: -80,
            duration: 240,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(opacity, {
            toValue: 0,
            duration: 200,
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]).start(() => {
          setToast((prev) => ({ ...prev, visible: false }));
        });
      }, 2400);
    },
    [opacity, translateY]
  );

  const accent =
    toast.variant === 'success'
      ? colors.positive
      : toast.variant === 'error'
      ? colors.negative
      : toast.variant === 'warning'
      ? colors.warning
      : colors.primary;

  const iconName: keyof typeof Feather.glyphMap =
    toast.variant === 'success'
      ? 'check-circle'
      : toast.variant === 'error'
      ? 'x-circle'
      : toast.variant === 'warning'
      ? 'alert-triangle'
      : 'info';

  const webBlur =
    Platform.OS === 'web'
      ? ({ backdropFilter: 'blur(18px) saturate(160%)', WebkitBackdropFilter: 'blur(18px) saturate(160%)' } as any)
      : {};

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast.visible && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.wrapper,
            { opacity, transform: [{ translateY }] },
          ]}
        >
          <View
            style={[
              styles.pill,
              {
                backgroundColor: isDark
                  ? 'rgba(34, 46, 66, 0.92)'
                  : 'rgba(255, 255, 255, 0.94)',
                borderColor: accent + '55',
              },
              webBlur,
            ]}
          >
            <View style={[styles.iconWrap, { backgroundColor: accent + '22' }]}>
              <Feather name={iconName} size={15} color={accent} />
            </View>
            <Text style={[styles.text, { color: colors.text }]} numberOfLines={2}>
              {toast.message}
            </Text>
          </View>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 54 : 38,
    left: Spacing.lg,
    right: Spacing.lg,
    zIndex: 9999,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 11,
    borderRadius: Radius.full,
    borderWidth: 1,
    maxWidth: 420,
    ...Shadows.lg,
  },
  iconWrap: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    ...Typography.bodyBold,
    fontSize: 13,
    flexShrink: 1,
  },
});
