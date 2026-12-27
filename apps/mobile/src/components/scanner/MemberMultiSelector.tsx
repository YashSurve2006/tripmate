import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Spacing, Typography } from '../../theme/tokens';
import { Avatar } from '../ui/Avatar';

export interface SelectableMember {
  userId: string;
  name: string;
  avatarUrl?: string | null;
  role?: string;
}

interface MemberMultiSelectorProps {
  members: SelectableMember[];
  selectedMemberIds: string[];
  payerId: string;
  currentUserId?: string;
  onToggleMember: (userId: string) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onSelectPayer: (userId: string) => void;
}

export const MemberMultiSelector: React.FC<MemberMultiSelectorProps> = ({
  members,
  selectedMemberIds,
  payerId,
  currentUserId,
  onToggleMember,
  onSelectAll,
  onClearSelection,
  onSelectPayer,
}) => {
  const { colors, isDark } = useTheme();

  if (members.length === 0) {
    return (
      <View
        style={[
          styles.emptyCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Feather name="users" size={24} color={colors.textSubtle} />
        <Text style={[styles.emptyText, { color: colors.textMuted }]}>
          This group has no active members yet. Add members to the group to split this bill.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Paid By Picker */}
      <Text style={[styles.subHeading, { color: colors.textSecondary }]}>Paid By</Text>
      <View style={styles.payerRow}>
        {members.map((m) => {
          const isPayer = payerId === m.userId;
          return (
            <TouchableOpacity
              key={`payer-${m.userId}`}
              activeOpacity={0.8}
              onPress={() => onSelectPayer(m.userId)}
              style={[
                styles.payerChip,
                {
                  backgroundColor: isPayer
                    ? isDark
                      ? 'rgba(96, 165, 250, 0.24)'
                      : colors.primaryMuted
                    : colors.surface,
                  borderColor: isPayer ? colors.primary : colors.border,
                },
              ]}
            >
              <Avatar name={m.name} url={m.avatarUrl} size="xs" />
              <Text
                style={[
                  styles.payerText,
                  {
                    color: isPayer
                      ? isDark
                        ? colors.primaryLight
                        : colors.primaryDark
                      : colors.text,
                    fontWeight: isPayer ? '700' : '500',
                  },
                ]}
              >
                {m.name}
                {m.userId === currentUserId ? ' (You)' : ''}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Split Participants Multi-Select */}
      <View style={styles.headerRow}>
        <Text style={[styles.subHeading, { color: colors.textSecondary, marginBottom: 0 }]}>
          Split Between ({selectedMemberIds.length} of {members.length})
        </Text>
        <View style={styles.bulkActions}>
          <TouchableOpacity
            onPress={onSelectAll}
            style={[styles.bulkBtn, { backgroundColor: colors.primaryMuted }]}
          >
            <Text style={[styles.bulkText, { color: colors.primary }]}>Select All</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={onClearSelection}
            style={[styles.bulkBtn, { backgroundColor: colors.surfaceAlt }]}
          >
            <Text style={[styles.bulkText, { color: colors.textSecondary }]}>Clear</Text>
          </TouchableOpacity>
        </View>
      </View>

      {selectedMemberIds.length === 0 && (
        <View
          style={[
            styles.hintBanner,
            { backgroundColor: colors.warningMuted, borderColor: colors.warning + '60' },
          ]}
        >
          <Feather name="info" size={14} color={colors.warning} />
          <Text style={[styles.hintText, { color: colors.warningText }]}>
            Select only the members who should share this bill.
          </Text>
        </View>
      )}

      <View style={styles.membersList}>
        {members.map((m) => {
          const isSelected = selectedMemberIds.includes(m.userId);
          return (
            <TouchableOpacity
              key={`member-${m.userId}`}
              activeOpacity={0.78}
              onPress={() => onToggleMember(m.userId)}
              style={[
                styles.memberRow,
                {
                  backgroundColor: isSelected
                    ? isDark
                      ? 'rgba(96, 165, 250, 0.16)'
                      : '#F5F3FF'
                    : colors.surface,
                  borderColor: isSelected ? colors.primary : colors.borderLight,
                },
              ]}
            >
              <Avatar name={m.name} url={m.avatarUrl} size="sm" />
              <View style={styles.memberInfo}>
                <Text style={[styles.memberName, { color: colors.text }]}>
                  {m.name}
                  {m.userId === currentUserId ? ' (You)' : ''}
                </Text>
                {m.role && (
                  <Text style={[styles.memberRole, { color: colors.textMuted }]}>
                    {m.role === 'ADMIN' ? 'Group Admin' : 'Member'}
                  </Text>
                )}
              </View>
              <MaterialCommunityIcons
                name={isSelected ? 'checkbox-marked' : 'checkbox-blank-outline'}
                size={23}
                color={isSelected ? colors.primary : colors.textTertiary}
              />
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: Spacing.xs + 2,
  },
  subHeading: {
    ...Typography.caption,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  payerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs + 2,
    marginBottom: Spacing.sm,
  },
  payerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: Radius.full,
    borderWidth: 1.5,
  },
  payerText: {
    ...Typography.caption,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  bulkActions: {
    flexDirection: 'row',
    gap: 6,
  },
  bulkBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  bulkText: {
    fontSize: 11,
    fontWeight: '700',
  },
  hintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 7,
    borderRadius: Radius.sm,
    borderWidth: 1,
    marginTop: 4,
  },
  hintText: {
    ...Typography.caption,
    fontWeight: '600',
    flex: 1,
  },
  membersList: {
    gap: 6,
    marginTop: 4,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm + 4,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    gap: Spacing.sm + 2,
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    ...Typography.bodyBold,
    fontSize: 14,
  },
  memberRole: {
    fontSize: 10.5,
    marginTop: 1,
  },
  emptyCard: {
    padding: Spacing.lg,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  emptyText: {
    ...Typography.caption,
    textAlign: 'center',
  },
});
