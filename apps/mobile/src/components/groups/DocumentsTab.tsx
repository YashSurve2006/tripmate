import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { DocumentItem } from '../common/DocumentItem';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { GroupDocumentRow } from '../../services/database';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Spacing, Typography } from '../../theme/tokens';

interface DocumentsTabProps {
  documents: GroupDocumentRow[];
  docCategories: readonly string[];
  searchQuery: string;
  categoryFilter: string;
  onSearchChange: (q: string) => void;
  onCategoryChange: (cat: string) => void;
  onAddDocument: () => void;
  onSelectDocument: (doc: GroupDocumentRow) => void;
}

export const DocumentsTab: React.FC<DocumentsTabProps> = ({
  documents,
  docCategories,
  searchQuery,
  categoryFilter,
  onSearchChange,
  onCategoryChange,
  onAddDocument,
  onSelectDocument,
}) => {
  const { colors } = useTheme();

  return (
    <View style={styles.tabContent}>
      <View
        style={[
          styles.searchBox,
          { backgroundColor: colors.surface, borderColor: colors.borderLight },
        ]}
      >
        <Feather name="search" size={18} color={colors.textSubtle} />
        <TextInput
          value={searchQuery}
          onChangeText={onSearchChange}
          placeholder="Search bills, receipts, tickets..."
          placeholderTextColor={colors.textSubtle}
          style={[styles.searchInput, { color: colors.text }]}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => onSearchChange('')}>
            <Feather name="x" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll}>
        {docCategories.map((cat) => (
          <TouchableOpacity
            key={cat}
            onPress={() => onCategoryChange(cat)}
            style={[
              styles.catFilterChip,
              {
                backgroundColor: categoryFilter === cat ? colors.primary : colors.surface,
                borderColor: categoryFilter === cat ? colors.primary : colors.borderLight,
              },
            ]}
          >
            <Text
              style={[
                styles.catFilterText,
                { color: categoryFilter === cat ? '#FFFFFF' : colors.text },
              ]}
            >
              {cat}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.headerActionRow}>
        <Text style={[styles.subheading, { color: colors.textMuted }]}>
          Group Repository • {documents.length} Document{documents.length === 1 ? '' : 's'}
        </Text>
        <Button
          title="Add Bill"
          size="sm"
          leftIcon={<Feather name="upload" size={14} color="#FFFFFF" />}
          onPress={onAddDocument}
        />
      </View>

      {documents.length === 0 ? (
        <EmptyState
          icon="file-document-outline"
          title="No Documents Found"
          description={
            searchQuery || categoryFilter !== 'ALL'
              ? 'No bills match your active filter.'
              : 'Every group stores its own independent hotel vouchers, cafe receipts, and invoices.'
          }
          actionTitle="Upload Document"
          onAction={onAddDocument}
        />
      ) : (
        documents.map((doc) => (
          <DocumentItem key={doc.id} document={doc} onPress={() => onSelectDocument(doc)} />
        ))
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  tabContent: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 8,
    marginBottom: Spacing.sm,
    gap: Spacing.xs,
  },
  searchInput: {
    flex: 1,
    ...Typography.body,
    paddingVertical: 0,
  },
  categoryScroll: {
    marginBottom: Spacing.sm,
  },
  catFilterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    marginRight: Spacing.xs,
  },
  catFilterText: {
    ...Typography.caption,
    fontWeight: '600',
  },
  headerActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  subheading: {
    ...Typography.caption,
    fontWeight: '600',
  },
});
