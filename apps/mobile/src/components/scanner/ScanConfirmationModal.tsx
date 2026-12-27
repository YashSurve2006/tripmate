import React from 'react';
import {
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { getExpenseCategoryMeta } from '../../constants/categories';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../theme/tokens';
import { formatCurrency } from '../../utils/finance';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';

export interface ConfirmationSplitLine {
  userId: string;
  name: string;
  amountPaise: number;
}

interface ScanConfirmationModalProps {
  visible: boolean;
  merchantName: string;
  expenseTitle: string;
  totalPaise: number;
  currency: string;
  billDate: string;
  billTime: string;
  groupName: string;
  payerName: string;
  categoryKey: string;
  splitMethod: 'EQUAL' | 'CUSTOM';
  splits: ConfirmationSplitLine[];
  notes: string;
  imageUri: string | null;
  mimeType?: string;
  saving: boolean;
  onEdit: () => void;
  onConfirm: () => void;
}

export const ScanConfirmationModal: React.FC<ScanConfirmationModalProps> = ({
  visible,
  merchantName,
  expenseTitle,
  totalPaise,
  currency,
  billDate,
  billTime,
  groupName,
  payerName,
  categoryKey,
  splitMethod,
  splits,
  notes,
  imageUri,
  mimeType,
  saving,
  onEdit,
  onConfirm,
}) => {
  const { colors, isDark } = useTheme();
  const catMeta = getExpenseCategoryMeta(categoryKey);
  const isPdf = mimeType === 'application/pdf';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onEdit}>
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <View style={[styles.sheet, { backgroundColor: colors.modalBg, borderColor: colors.border }]}>
          {/* Handle Bar */}
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
          </View>

          <View style={[styles.header, { borderBottomColor: colors.borderLight }]}>
            <Text style={[styles.title, { color: colors.text }]}>Confirm Scanned Expense</Text>
            <TouchableOpacity onPress={onEdit} disabled={saving} style={styles.closeBtn}>
              <Feather name="x" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {/* Hero Amount Card */}
            <View
              style={[
                styles.heroBox,
                {
                  backgroundColor: isDark ? 'rgba(96, 165, 250, 0.14)' : '#F5F3FF',
                  borderColor: colors.primary + '35',
                },
              ]}
            >
              {imageUri && (
                isPdf ? (
                  <View style={[styles.thumbPdf, { backgroundColor: '#FEE2E2' }]}>
                    <MaterialCommunityIcons name="file-pdf-box" size={32} color="#EF4444" />
                  </View>
                ) : (
                  <Image source={{ uri: imageUri }} style={styles.thumb} resizeMode="cover" />
                )
              )}
              <View style={{ flex: 1 }}>
                <Text style={[styles.merchantText, { color: colors.textSecondary }]} numberOfLines={1}>
                  {merchantName || expenseTitle}
                </Text>
                <Text style={[styles.heroAmount, { color: colors.primary }]}>
                  {formatCurrency(totalPaise, currency)}
                </Text>
                <Text style={[styles.heroMeta, { color: colors.textMuted }]}>
                  {billDate || 'Today'}
                  {billTime ? ` • ${billTime}` : ''}
                </Text>
              </View>
            </View>

            {/* Key Summary Rows */}
            <View style={[styles.detailsCard, { backgroundColor: colors.surfaceAlt }]}>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Expense Title</Text>
                <Text style={[styles.detailVal, { color: colors.text }]} numberOfLines={1}>
                  {expenseTitle}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Group</Text>
                <Text style={[styles.detailVal, { color: colors.text }]} numberOfLines={1}>
                  {groupName}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Paid By</Text>
                <Text style={[styles.detailVal, { color: colors.text }]}>{payerName}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Category</Text>
                <View style={styles.catInline}>
                  <MaterialCommunityIcons name={catMeta.icon} size={14} color={catMeta.color} />
                  <Text style={[styles.detailVal, { color: colors.text }]}>{catMeta.label}</Text>
                </View>
              </View>
              {notes.trim().length > 0 && (
                <View style={styles.detailRow}>
                  <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Notes</Text>
                  <Text style={[styles.detailVal, { color: colors.text }]} numberOfLines={2}>
                    {notes.trim()}
                  </Text>
                </View>
              )}
            </View>

            {/* Member Split Breakdown */}
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
              {splitMethod === 'EQUAL' ? 'Equal Split' : 'Custom Split'} ({splits.length} member
              {splits.length === 1 ? '' : 's'})
            </Text>
            <View
              style={[
                styles.splitsCard,
                { backgroundColor: colors.surface, borderColor: colors.borderLight },
              ]}
            >
              {splits.map((s, idx) => (
                <View
                  key={s.userId}
                  style={[
                    styles.splitRow,
                    idx < splits.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: colors.borderLight,
                    },
                  ]}
                >
                  <Avatar name={s.name} size="xs" />
                  <Text style={[styles.splitName, { color: colors.text }]} numberOfLines={1}>
                    {s.name}
                  </Text>
                  <Text style={[styles.splitAmt, { color: colors.text }]}>
                    {formatCurrency(s.amountPaise, currency)}
                  </Text>
                </View>
              ))}
            </View>
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: colors.borderLight }]}>
            <Button
              title="Edit Details"
              variant="outline"
              onPress={onEdit}
              disabled={saving}
              style={{ flex: 1 }}
            />
            <Button
              title={saving ? 'Saving...' : 'Confirm & Add Expense'}
              variant="primary"
              loading={saving}
              disabled={saving}
              onPress={onConfirm}
              style={{ flex: 1.5 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderWidth: 1,
    ...Shadows.lg,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 4,
    borderBottomWidth: 1,
  },
  title: {
    ...Typography.h3,
    fontSize: 17,
  },
  closeBtn: {
    padding: 4,
  },
  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  heroBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  thumb: {
    width: 56,
    height: 68,
    borderRadius: Radius.sm,
  },
  thumbPdf: {
    width: 56,
    height: 68,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  merchantText: {
    ...Typography.caption,
    fontWeight: '700',
  },
  heroAmount: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
    marginVertical: 2,
  },
  heroMeta: {
    ...Typography.tiny,
  },
  detailsCard: {
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: 8,
    marginBottom: Spacing.md,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.md,
  },
  detailLabel: {
    ...Typography.caption,
  },
  detailVal: {
    ...Typography.caption,
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'right',
  },
  catInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sectionLabel: {
    ...Typography.caption,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: Spacing.xs,
  },
  splitsCard: {
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: 9,
  },
  splitName: {
    ...Typography.caption,
    fontWeight: '600',
    flex: 1,
  },
  splitAmt: {
    ...Typography.bodyBold,
    fontSize: 13.5,
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: 30,
    borderTopWidth: 1,
  },
});
