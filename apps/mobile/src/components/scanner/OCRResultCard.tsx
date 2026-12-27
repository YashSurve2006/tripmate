import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { AmountCandidate, ParsedReceipt } from '../../services/ocr/types';
import { useTheme } from '../../theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../theme/tokens';
import { formatCurrency } from '../../utils/finance';
import { OCRConfidenceIndicator } from './OCRConfidenceIndicator';

interface OCRResultCardProps {
  parsed: ParsedReceipt;
  selectedTotalPaise: number;
  currency: string;
  onSelectCandidate: (candidate: AmountCandidate) => void;
}

export const OCRResultCard: React.FC<OCRResultCardProps> = ({
  parsed,
  selectedTotalPaise,
  currency,
  onSelectCandidate,
}) => {
  const { colors, isDark } = useTheme();
  const [showItems, setShowItems] = useState(parsed.lineItems.length > 0 && parsed.lineItems.length <= 8);
  const [showRawText, setShowRawText] = useState(false);

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderLight }]}>
      {/* Top Status Strip */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View style={[styles.iconBox, { backgroundColor: colors.primaryMuted }]}>
            <MaterialCommunityIcons name="text-recognition" size={18} color={colors.primary} />
          </View>
          <View>
            <Text style={[styles.cardTitle, { color: colors.text }]}>On-Device OCR Summary</Text>
            <Text style={[styles.cardMeta, { color: colors.textMuted }]}>
              Google ML Kit • {(parsed.ocrMeta.processingTimeMs / 1000).toFixed(1)}s
              {parsed.ocrMeta.pageCount > 1 ? ` • ${parsed.ocrMeta.pageCount} pages` : ''}
            </Text>
          </View>
        </View>
        <OCRConfidenceIndicator
          level={parsed.overallConfidenceLevel}
          score={parsed.overallConfidence}
          showPercent
        />
      </View>

      {/* Arithmetic Verification Banner */}
      {parsed.isArithmeticVerified ? (
        <View
          style={[
            styles.verifyBanner,
            { backgroundColor: colors.positiveMuted, borderColor: colors.positive + '50' },
          ]}
        >
          <Feather name="check-circle" size={14} color={colors.positive} />
          <Text style={[styles.verifyText, { color: colors.positiveText }]}>
            Math verified — subtotal, taxes, and charges match the detected total.
          </Text>
        </View>
      ) : null}

      {/* Warnings (Ambiguous Totals / Missing Fields / Quality) */}
      {parsed.warnings.length > 0 && (
        <View
          style={[
            styles.warningBox,
            { backgroundColor: colors.warningMuted, borderColor: colors.warning + '70' },
          ]}
        >
          <Feather name="alert-triangle" size={15} color={colors.warning} />
          <View style={{ flex: 1 }}>
            {parsed.warnings.slice(0, 3).map((w, i) => (
              <Text key={i} style={[styles.warningText, { color: colors.warningText }]}>
                • {w}
              </Text>
            ))}
          </View>
        </View>
      )}

      {/* Multiple Total Candidates Selector */}
      {parsed.totalCandidates.length > 1 && (
        <View style={styles.candidatesSection}>
          <Text style={[styles.subLabel, { color: colors.textSecondary }]}>
            {parsed.isTotalAmbiguous
              ? 'Multiple totals found — tap the correct final amount:'
              : 'Other amounts detected on bill:'}
          </Text>
          <View style={styles.candidatesRow}>
            {parsed.totalCandidates.map((cand, idx) => {
              const active = selectedTotalPaise === cand.amountPaise;
              return (
                <TouchableOpacity
                  key={`${cand.amountPaise}-${idx}`}
                  onPress={() => onSelectCandidate(cand)}
                  style={[
                    styles.candidateChip,
                    {
                      backgroundColor: active
                        ? isDark
                          ? 'rgba(96, 165, 250, 0.25)'
                          : colors.primaryMuted
                        : colors.surfaceAlt,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.candidateAmt,
                      { color: active ? colors.primary : colors.text },
                    ]}
                  >
                    {formatCurrency(cand.amountPaise, currency)}
                  </Text>
                  <Text style={[styles.candidateLabel, { color: colors.textMuted }]} numberOfLines={1}>
                    {cand.isReconciled ? '✓ ' : ''}
                    {cand.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {/* Quick Metadata Pills (GSTIN / Payment Method) */}
      {(parsed.gstin || parsed.paymentMethod || parsed.categoryReason) && (
        <View style={styles.metaPills}>
          {parsed.paymentMethod && (
            <View style={[styles.metaPill, { backgroundColor: colors.surfaceAlt }]}>
              <Feather name="credit-card" size={11} color={colors.textSecondary} />
              <Text style={[styles.metaPillText, { color: colors.textSecondary }]}>
                {parsed.paymentMethod}
              </Text>
            </View>
          )}
          {parsed.gstin && (
            <View style={[styles.metaPill, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.metaPillText, { color: colors.textSecondary }]}>
                GSTIN: {parsed.gstin}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Expandable Line Items */}
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => setShowItems((p) => !p)}
        style={[styles.accordionHeader, { borderTopColor: colors.borderLight }]}
      >
        <View style={styles.accordionLeft}>
          <Feather name="list" size={15} color={colors.primary} />
          <Text style={[styles.accordionTitle, { color: colors.text }]}>
            Detected Line Items ({parsed.lineItems.length})
          </Text>
        </View>
        <Feather name={showItems ? 'chevron-up' : 'chevron-down'} size={17} color={colors.textMuted} />
      </TouchableOpacity>

      {showItems && (
        <View style={styles.itemsBox}>
          {parsed.lineItems.length === 0 ? (
            <Text style={[styles.noItemsText, { color: colors.textMuted }]}>
              No individual line items were clearly detected on this receipt.
            </Text>
          ) : (
            parsed.lineItems.map((item, idx) => (
              <View
                key={item.id}
                style={[
                  styles.itemRow,
                  idx < parsed.lineItems.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: colors.borderLight,
                  },
                ]}
              >
                <View style={{ flex: 1, paddingRight: Spacing.sm }}>
                  <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={2}>
                    {item.name}
                  </Text>
                  <Text style={[styles.itemSub, { color: colors.textMuted }]}>
                    Qty {item.quantity}
                    {item.unitPricePaise !== null
                      ? ` × ${formatCurrency(item.unitPricePaise, currency)}`
                      : ''}
                  </Text>
                </View>
                <Text style={[styles.itemPrice, { color: colors.text }]}>
                  {formatCurrency(item.totalPricePaise, currency)}
                </Text>
              </View>
            ))
          )}
        </View>
      )}

      {/* Collapsible Raw OCR Text Inspector */}
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => setShowRawText((p) => !p)}
        style={[styles.accordionHeader, { borderTopColor: colors.borderLight }]}
      >
        <View style={styles.accordionLeft}>
          <Feather name="align-left" size={15} color={colors.textMuted} />
          <Text style={[styles.accordionTitle, { color: colors.textSecondary }]}>
            Raw OCR Text ({parsed.reconstructedLines.length} lines)
          </Text>
        </View>
        <Feather name={showRawText ? 'chevron-up' : 'chevron-down'} size={17} color={colors.textMuted} />
      </TouchableOpacity>

      {showRawText && (
        <View style={[styles.rawTextBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text style={[styles.rawText, { color: colors.textSecondary }]} selectable>
            {parsed.reconstructedLines.join('\n') || parsed.rawText}
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...Shadows.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    ...Typography.bodyBold,
    fontSize: 14,
  },
  cardMeta: {
    ...Typography.tiny,
    marginTop: 1,
  },
  verifyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 3,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  verifyText: {
    ...Typography.caption,
    fontWeight: '600',
    flex: 1,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 4,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  warningText: {
    ...Typography.caption,
    fontSize: 11.5,
    lineHeight: 16,
  },
  candidatesSection: {
    marginTop: Spacing.sm + 2,
  },
  subLabel: {
    ...Typography.caption,
    fontWeight: '700',
    marginBottom: 6,
  },
  candidatesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs + 2,
  },
  candidateChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    minWidth: 96,
  },
  candidateAmt: {
    ...Typography.bodyBold,
    fontSize: 13,
  },
  candidateLabel: {
    fontSize: 9.5,
    fontWeight: '600',
    marginTop: 1,
  },
  metaPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginTop: Spacing.sm,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  metaPillText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.sm + 2,
    paddingTop: Spacing.sm + 2,
    borderTopWidth: 1,
  },
  accordionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  accordionTitle: {
    ...Typography.caption,
    fontWeight: '700',
  },
  itemsBox: {
    marginTop: Spacing.xs + 2,
  },
  noItemsText: {
    ...Typography.caption,
    fontStyle: 'italic',
    paddingVertical: Spacing.xs,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
  },
  itemName: {
    ...Typography.caption,
    fontWeight: '600',
  },
  itemSub: {
    fontSize: 10.5,
    marginTop: 1,
  },
  itemPrice: {
    ...Typography.caption,
    fontWeight: '700',
  },
  rawTextBox: {
    marginTop: Spacing.xs + 2,
    padding: Spacing.sm + 2,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  rawText: {
    fontSize: 11,
    lineHeight: 16,
  },
});
