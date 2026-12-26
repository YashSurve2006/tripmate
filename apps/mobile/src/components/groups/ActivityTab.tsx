import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { EmptyState } from '../ui/EmptyState';
import { ActivityRow } from '../../services/database';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../theme/tokens';

interface ActivityTabProps {
  activities: ActivityRow[];
}

export const ActivityTab: React.FC<ActivityTabProps> = ({ activities }) => {
  const { colors } = useTheme();

  return (
    <View style={styles.tabContent}>
      <Text style={[styles.subheading, { color: colors.textMuted, marginBottom: Spacing.sm }]}>
        Audit history & verified events
      </Text>

      {activities.length === 0 ? (
        <EmptyState
          icon="history"
          title="No Activities Yet"
          description="Events like expense creation, settlements, and receipt uploads are logged here."
        />
      ) : (
        <View
          style={[
            styles.cardList,
            { backgroundColor: colors.surface, borderColor: colors.borderLight },
          ]}
        >
          {activities.map((act, idx) => (
            <View
              key={act.id || idx}
              style={[
                styles.activityRow,
                idx < activities.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: colors.borderLight,
                },
              ]}
            >
              <View style={[styles.activityDot, { backgroundColor: colors.primary }]} />
              <View style={styles.activityInfo}>
                <Text style={[styles.activityMsg, { color: colors.text }]}>{act.message}</Text>
                <Text style={[styles.activityTime, { color: colors.textMuted }]}>
                  {new Date(act.created_at).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  tabContent: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
  },
  subheading: {
    ...Typography.caption,
    fontWeight: '600',
  },
  cardList: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    ...Shadows.sm,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  activityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
  },
  activityInfo: {
    flex: 1,
  },
  activityMsg: {
    ...Typography.body,
    fontWeight: '500',
  },
  activityTime: {
    ...Typography.tiny,
    marginTop: 2,
  },
});
