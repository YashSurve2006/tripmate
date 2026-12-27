import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Spacing, Typography } from '../../theme/tokens';
import { formatCurrency } from '../../utils/finance';

interface GroupSelectorProps {
  groups: any[];
  selectedGroupId: string;
  onSelectGroup: (groupId: string) => void;
  onCreateGroup?: () => void;
}

const GROUP_TYPE_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  TRIP: 'airplane',
  ROOMMATES: 'home',
  OUTING: 'cafe',
  EVENT: 'calendar',
  OTHER: 'people',
};

export const GroupSelector: React.FC<GroupSelectorProps> = ({
  groups,
  selectedGroupId,
  onSelectGroup,
  onCreateGroup,
}) => {
  const { colors, isDark } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        (g.name || '').toLowerCase().includes(q) ||
        (g.type || '').toLowerCase().includes(q) ||
        (g.description || '').toLowerCase().includes(q)
    );
  }, [groups, searchQuery]);

  if (groups.length === 0) {
    return (
      <View
        style={[
          styles.emptyCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Ionicons name="people-outline" size={32} color={colors.textSubtle} />
        <Text style={[styles.emptyTitle, { color: colors.text }]}>No Groups Available</Text>
        <Text style={[styles.emptySub, { color: colors.textMuted }]}>
          Create a group first so you can attach and split this scanned bill.
        </Text>
        {onCreateGroup && (
          <TouchableOpacity
            onPress={onCreateGroup}
            style={[styles.createBtn, { backgroundColor: colors.primary }]}
          >
            <Feather name="plus" size={15} color="#FFFFFF" />
            <Text style={styles.createBtnText}>Create Group</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {groups.length > 3 && (
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
          ]}
        >
          <Feather name="search" size={15} color={colors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search groups..."
            placeholderTextColor={colors.placeholder}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Feather name="x" size={15} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {filtered.length === 0 ? (
        <Text style={[styles.noMatch, { color: colors.textMuted }]}>
          No groups match "{searchQuery}".
        </Text>
      ) : (
        <View style={styles.list}>
          {filtered.map((g) => {
            const isSelected = g.id === selectedGroupId;
            const activeMembers = (g.members || []).filter((m: any) => m.isActive !== false);
            const iconName = GROUP_TYPE_ICON[g.type] || 'people';

            return (
              <TouchableOpacity
                key={g.id}
                activeOpacity={0.82}
                onPress={() => onSelectGroup(g.id)}
                style={[
                  styles.groupRow,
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
                <View
                  style={[
                    styles.groupIcon,
                    {
                      backgroundColor: isSelected ? colors.primary : colors.primaryMuted,
                    },
                  ]}
                >
                  <Ionicons
                    name={iconName}
                    size={18}
                    color={isSelected ? '#FFFFFF' : colors.primary}
                  />
                </View>

                <View style={styles.groupInfo}>
                  <Text style={[styles.groupName, { color: colors.text }]} numberOfLines={1}>
                    {g.name}
                  </Text>
                  <Text style={[styles.groupMeta, { color: colors.textMuted }]}>
                    {activeMembers.length} member{activeMembers.length === 1 ? '' : 's'} •{' '}
                    {g.type} • Spent {formatCurrency(g.totalSpentPaise || 0, g.currency || 'INR')}
                  </Text>
                </View>

                <View
                  style={[
                    styles.radio,
                    {
                      borderColor: isSelected ? colors.primary : colors.inputBorder,
                      backgroundColor: isSelected ? colors.primary : 'transparent',
                    },
                  ]}
                >
                  {isSelected && <Feather name="check" size={12} color="#FFFFFF" />}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: Spacing.xs + 2,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginBottom: 4,
  },
  searchInput: {
    flex: 1,
    ...Typography.body,
    paddingVertical: 0,
  },
  list: {
    gap: Spacing.xs + 2,
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.sm + 4,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    gap: Spacing.sm + 2,
  },
  groupIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupInfo: {
    flex: 1,
  },
  groupName: {
    ...Typography.bodyBold,
    fontSize: 14.5,
  },
  groupMeta: {
    ...Typography.tiny,
    marginTop: 2,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noMatch: {
    ...Typography.caption,
    textAlign: 'center',
    paddingVertical: Spacing.md,
  },
  emptyCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: Spacing.lg,
    alignItems: 'center',
  },
  emptyTitle: {
    ...Typography.bodyBold,
    marginTop: Spacing.xs,
  },
  emptySub: {
    ...Typography.caption,
    textAlign: 'center',
    marginTop: 3,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.md,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: Radius.full,
  },
  createBtnText: {
    color: '#FFFFFF',
    ...Typography.caption,
    fontWeight: '700',
  },
});
