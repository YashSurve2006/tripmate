import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Tabs, useRouter } from 'expo-router';
import { Feather, Ionicons } from '@expo/vector-icons';
import { ScalePressable } from '../../src/components/ui/Motion';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius, Shadows, Typography } from '../../src/theme/tokens';

export default function TabLayout() {
  const router = useRouter();
  const { colors, isDark } = useTheme();

  const webBlur =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(22px) saturate(180%)',
          WebkitBackdropFilter: 'blur(22px) saturate(180%)',
        } as any)
      : {};

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSubtle,
        tabBarStyle: [
          styles.tabBar,
          {
            backgroundColor: isDark
              ? 'rgba(34, 46, 66, 0.86)'
              : 'rgba(255, 255, 255, 0.88)',
            borderColor: isDark
              ? 'rgba(148, 179, 222, 0.22)'
              : 'rgba(15, 23, 42, 0.08)',
            borderTopColor: isDark
              ? 'rgba(255, 255, 255, 0.22)'
              : 'rgba(255, 255, 255, 0.95)',
          },
          webBlur,
        ],
        tabBarLabelStyle: styles.tabBarLabel,
      }}
    >
      {/* 1. Home */}
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'home' : 'home-outline'}
              size={22}
              color={color as string}
            />
          ),
        }}
      />

      {/* 2. Groups */}
      <Tabs.Screen
        name="groups"
        options={{
          title: 'Groups',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'people' : 'people-outline'}
              size={22}
              color={color as string}
            />
          ),
        }}
      />

      {/* 3. Add Expense - Center Prominent Action Button */}
      <Tabs.Screen
        name="add-expense-tab"
        options={{
          title: '',
          tabBarButton: () => (
            <ScalePressable
              scaleTo={0.9}
              onPress={() => router.push('/add-expense')}
              style={styles.centerButtonWrapper}
              accessibilityLabel="Add expense"
            >
              <LinearGradient
                colors={colors.primaryGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[
                  styles.centerButton,
                  {
                    borderColor: isDark ? colors.surface : '#FFFFFF',
                  },
                ]}
              >
                <Feather name="plus" size={26} color="#FFFFFF" />
              </LinearGradient>
            </ScalePressable>
          ),
        }}
      />

      {/* 4. Insights */}
      <Tabs.Screen
        name="insights"
        options={{
          title: 'Insights',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'pie-chart' : 'pie-chart-outline'}
              size={22}
              color={color as string}
            />
          ),
        }}
      />

      {/* 5. Profile */}
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'person' : 'person-outline'}
              size={22}
              color={color as string}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 12,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderTopWidth: 1.25,
    height: 66,
    paddingBottom: 8,
    paddingTop: 8,
    ...Shadows.lg,
  },
  tabBarLabel: {
    ...Typography.tiny,
    fontWeight: '600',
  },
  centerButtonWrapper: {
    top: -14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.lg,
    borderWidth: 3,
  },
});
