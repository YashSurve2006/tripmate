import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { CalendarPickerModal } from '../../src/components/common/CalendarPickerModal';
import { BillImagePreview } from '../../src/components/scanner/BillImagePreview';
import { ExpenseSplitPreview } from '../../src/components/scanner/ExpenseSplitPreview';
import { GroupSelector } from '../../src/components/scanner/GroupSelector';
import {
  MemberMultiSelector,
  SelectableMember,
} from '../../src/components/scanner/MemberMultiSelector';
import { OCRConfidenceIndicator } from '../../src/components/scanner/OCRConfidenceIndicator';
import { OCRResultCard } from '../../src/components/scanner/OCRResultCard';
import { ScanConfirmationModal } from '../../src/components/scanner/ScanConfirmationModal';
import { AnomalyWarningBanner, LineItemSmartSplitter } from '../../src/components/ai';
import {
  ExpenseAnomalyWarning,
  HistoricalExpenseSnapshot,
  SmartSplitItem,
  calculateItemizedSplit,
  classifyItemTag,
  detectExpenseAnomalies,
} from '../../src/services/ai';
import { Button } from '../../src/components/ui/Button';
import { Loading } from '../../src/components/ui/Loading';
import { useToast } from '../../src/components/ui/Toast';
import {
  EXPENSE_CATEGORIES,
  mapExpenseCategoryToDocCategory,
} from '../../src/constants/categories';
import { useAuth } from '../../src/context/AuthContext';
import { api } from '../../src/services/api';
import {
  AmountCandidate,
  BillAttachmentService,
  BillImageProcessor,
  BillScanSession,
  clearScanSession,
  loadPendingScanSession,
  saveScanSession,
  setPendingCaptureInput,
} from '../../src/services/ocr';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../src/theme/tokens';
import { pickImageFromGallery } from '../../src/utils/documentPicker';
import {
  calculateEqualSplit,
  formatCurrency,
  parseAmountToPaise,
  validateCustomSplit,
} from '../../src/utils/finance';

function paiseToInput(paise: number | null | undefined): string {
  if (paise === null || paise === undefined || paise <= 0) return '';
  return (paise / 100).toFixed(2);
}

export default function ExpenseReviewScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { colors, isDark } = useTheme();
  const { showToast } = useToast();

  const [session, setSession] = useState<BillScanSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState<any[]>([]);

  // Original attachment state (user can replace/remove/rotate)
  const [attachmentUri, setAttachmentUri] = useState<string | null>(null);
  const [attachmentFileName, setAttachmentFileName] = useState<string>('');
  const [attachmentMimeType, setAttachmentMimeType] = useState<string>('image/jpeg');
  const [attachmentSizeBytes, setAttachmentSizeBytes] = useState<number>(0);
  const [rotating, setRotating] = useState(false);

  // Editable OCR-populated fields
  const [merchantName, setMerchantName] = useState('');
  const [expenseTitle, setExpenseTitle] = useState('');
  const [totalAmountStr, setTotalAmountStr] = useState('');
  const [billDate, setBillDate] = useState(''); // YYYY-MM-DD
  const [billTime, setBillTime] = useState('');
  const [subtotalStr, setSubtotalStr] = useState('');
  const [taxStr, setTaxStr] = useState('');
  const [cgstStr, setCgstStr] = useState('');
  const [sgstStr, setSgstStr] = useState('');
  const [igstStr, setIgstStr] = useState('');
  const [serviceChargeStr, setServiceChargeStr] = useState('');
  const [discountStr, setDiscountStr] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [category, setCategory] = useState('OTHER');
  const [notes, setNotes] = useState('');
  const [showTaxDetails, setShowTaxDetails] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);

  // Group, Member, Payer & Split state
  const [selectedGroupId, setSelectedGroupId] = useState('');
  // IMPORTANT: Do NOT auto-select every member — starts empty!
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [payerId, setPayerId] = useState('');
  const [splitMethod, setSplitMethod] = useState<'EQUAL' | 'CUSTOM' | 'BY_ITEM'>('EQUAL');
  const [customShares, setCustomShares] = useState<Record<string, string>>({});
  const [smartSplitItems, setSmartSplitItems] = useState<SmartSplitItem[]>([]);
  const [groupHistory, setGroupHistory] = useState<HistoricalExpenseSnapshot[]>([]);

  // Confirmation & Save state
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const saveLockRef = useRef(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const hydrateFromSession = useCallback((loaded: BillScanSession) => {
    const p = loaded.parsedReceipt;
    setSession(loaded);
    setAttachmentUri(loaded.asset.originalUri);
    setAttachmentFileName(loaded.asset.fileName);
    setAttachmentMimeType(loaded.asset.mimeType);
    setAttachmentSizeBytes(loaded.asset.fileSizeBytes);

    setMerchantName(p.merchantName.value || '');
    setExpenseTitle(p.expenseTitle.value || p.merchantName.value || '');
    setTotalAmountStr(paiseToInput(p.totalAmountPaise.value));
    setBillDate(p.billDate.value || '');
    setBillTime(p.billTime.value || '');
    setSubtotalStr(paiseToInput(p.subtotalPaise.value));
    setTaxStr(paiseToInput(p.taxPaise.value));
    setCgstStr(paiseToInput(p.cgstPaise.value));
    setSgstStr(paiseToInput(p.sgstPaise.value));
    setIgstStr(paiseToInput(p.igstPaise.value));
    setServiceChargeStr(paiseToInput(p.serviceChargePaise.value));
    setDiscountStr(paiseToInput(p.discountPaise.value));
    setInvoiceNumber(p.invoiceNumber.value || '');
    setCategory(p.suggestedCategory || 'OTHER');

    const hasSecondaryTax = Boolean(
      p.subtotalPaise.value ||
        p.cgstPaise.value ||
        p.sgstPaise.value ||
        p.igstPaise.value ||
        p.serviceChargePaise.value ||
        p.discountPaise.value
    );
    setShowTaxDetails(hasSecondaryTax);

    // Build clean optional notes cue (no fabricated info)
    const noteParts: string[] = [];
    if (p.invoiceNumber.value) noteParts.push(`Invoice #${p.invoiceNumber.value}`);
    if (p.paymentMethod) noteParts.push(`Paid via ${p.paymentMethod}`);
    setNotes(noteParts.join(' • '));

    // Hydrate Line-Item Smart Split items with automatic Veg / Non-Veg / Drinks / Dessert / Shared tags
    setSmartSplitItems(
      (p.lineItems || []).map((li, idx) => ({
        id: `item-${idx + 1}`,
        name: li.name,
        quantity: li.quantity || 1,
        unitPricePaise: li.unitPricePaise ?? null,
        totalPricePaise: li.totalPricePaise,
        tag: classifyItemTag(li.name),
        assignedUserIds: [],
      }))
    );
  }, []);

  const loadGroups = useCallback(async () => {
    try {
      const gList = await api.getGroups();
      setGroups(gList);
    } catch (err) {
      console.warn('Failed to load groups:', err);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const [loadedSession, gList] = await Promise.all([
        loadPendingScanSession(),
        api.getGroups(),
      ]);
      setGroups(gList);
      if (loadedSession) {
        hydrateFromSession(loadedSession);
      }
      setLoading(false);
    })();
  }, [hydrateFromSession]);

  // Refresh groups when returning from Create Group modal
  useFocusEffect(
    useCallback(() => {
      loadGroups();
    }, [loadGroups])
  );

  const selectedGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) || null,
    [groups, selectedGroupId]
  );

  const groupMembers: SelectableMember[] = useMemo(() => {
    if (!selectedGroup) return [];
    return (selectedGroup.members || [])
      .filter((m: any) => m.isActive !== false)
      .map((m: any) => ({
        userId: m.userId || m.id,
        name: m.name || 'Member',
        avatarUrl: m.avatarUrl || null,
        role: m.role,
      }));
  }, [selectedGroup]);

  const activeCurrency = selectedGroup?.currency || session?.parsedReceipt.currency.value || 'INR';
  const totalPaise = parseAmountToPaise(totalAmountStr);

  const handleSelectGroup = (groupId: string) => {
    setSelectedGroupId(groupId);
    // Reset selected split members — user explicitly chooses who shares this bill!
    setSelectedMemberIds([]);
    setCustomShares({});
    setValidationError(null);

    const grp = groups.find((g) => g.id === groupId);
    const active = (grp?.members || []).filter((m: any) => m.isActive !== false);
    const currentUserInGroup = active.find((m: any) => (m.userId || m.id) === user?.id);
    // Default payer to current user ONLY if reliably present in this group
    setPayerId(currentUserInGroup ? user!.id : '');
  };

  const handleToggleMember = (userId: string) => {
    setSelectedMemberIds((prev) => {
      if (prev.includes(userId)) {
        return prev.filter((id) => id !== userId);
      }
      return [...prev, userId];
    });
    setValidationError(null);
  };

  const handleSelectAllMembers = () => {
    setSelectedMemberIds(groupMembers.map((m) => m.userId));
    setValidationError(null);
  };

  const handleClearMembers = () => {
    setSelectedMemberIds([]);
    setCustomShares({});
  };

  const handleSplitMethodChange = (method: 'EQUAL' | 'CUSTOM') => {
    setSplitMethod(method);
    setValidationError(null);
    if (method === 'CUSTOM' && totalPaise > 0 && selectedMemberIds.length > 0) {
      const eq = calculateEqualSplit(totalPaise, selectedMemberIds);
      const next: Record<string, string> = {};
      for (const s of eq) {
        next[s.userId] = (s.amountPaise / 100).toFixed(2);
      }
      setCustomShares(next);
    }
  };

  const handleCustomShareChange = (userId: string, val: string) => {
    const cleaned = val.replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    const sanitized = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : cleaned;
    setCustomShares((prev) => ({ ...prev, [userId]: sanitized }));
    setValidationError(null);
  };

  const handleSplitEvenlyCustom = () => {
    if (totalPaise <= 0 || selectedMemberIds.length === 0) return;
    const eq = calculateEqualSplit(totalPaise, selectedMemberIds);
    const next: Record<string, string> = {};
    for (const s of eq) {
      next[s.userId] = (s.amountPaise / 100).toFixed(2);
    }
    setCustomShares(next);
  };

  const handleResetCustom = () => {
    const next: Record<string, string> = {};
    for (const id of selectedMemberIds) {
      next[id] = '0.00';
    }
    setCustomShares(next);
  };

  const handleSelectAmountCandidate = (cand: AmountCandidate) => {
    setTotalAmountStr((cand.amountPaise / 100).toFixed(2));
    setValidationError(null);
    showToast(`Total set to ${formatCurrency(cand.amountPaise, activeCurrency)}`, 'info');
  };

  const handleRotateOriginal = async () => {
    if (!attachmentUri || rotating) return;
    setRotating(true);
    try {
      const rotated = await BillImageProcessor.rotateImage90(attachmentUri);
      setAttachmentUri(rotated.uri);
      if (session) {
        const updated: BillScanSession = {
          ...session,
          asset: { ...session.asset, originalUri: rotated.uri },
        };
        setSession(updated);
        await saveScanSession(updated);
      }
    } catch {
      Alert.alert('Rotation Failed', 'Could not rotate receipt image.');
    } finally {
      setRotating(false);
    }
  };

  const handleRetake = () => {
    router.replace('/bill-scanner/camera' as any);
  };

  const handleReplaceImage = async () => {
    const file = await pickImageFromGallery();
    if (!file) return;
    Alert.alert(
      'Re-run OCR?',
      'Would you like to run OCR on the new image to refresh extracted fields, or just replace the attached photo?',
      [
        {
          text: 'Just Replace Photo',
          onPress: () => {
            setAttachmentUri(file.uri);
            setAttachmentFileName(file.name);
            setAttachmentMimeType(file.mimeType || 'image/jpeg');
            setAttachmentSizeBytes(file.size);
          },
        },
        {
          text: 'Scan New Image',
          onPress: () => {
            setPendingCaptureInput({
              uri: file.uri,
              fileName: file.name,
              mimeType: file.mimeType || 'image/jpeg',
              fileSizeBytes: file.size,
              source: 'GALLERY',
            });
            router.replace('/bill-scanner?autoStart=1' as any);
          },
        },
      ]
    );
  };

  const handleRemoveImage = () => {
    Alert.alert('Remove Receipt Image?', 'You can still save the expense without an attachment.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          setAttachmentUri(null);
          setAttachmentFileName('');
        },
      },
    ]);
  };

  useEffect(() => {
    if (!selectedGroupId) {
      setGroupHistory([]);
      return;
    }
    api
      .getExpenseDetectionContext(selectedGroupId)
      .then((rows) => setGroupHistory(rows || []))
      .catch(() => setGroupHistory([]));
  }, [selectedGroupId]);

  // Compute exact final splits for validation and confirmation preview
  const finalSplits = useMemo(() => {
    if (totalPaise <= 0 || selectedMemberIds.length === 0) return [];
    if (splitMethod === 'BY_ITEM' && smartSplitItems.length > 0) {
      const itemized = calculateItemizedSplit({
        items: smartSplitItems,
        memberIds: selectedMemberIds,
        grandTotalPaise: totalPaise,
        taxPaise: parseAmountToPaise(taxStr) || 0,
        serviceChargePaise: parseAmountToPaise(serviceChargeStr) || 0,
        discountPaise: parseAmountToPaise(discountStr) || 0,
      });
      return itemized.shares.map((s) => {
        const m = groupMembers.find((gm) => gm.userId === s.userId);
        return {
          userId: s.userId,
          name: m?.name || 'Member',
          amountPaise: s.totalPaise,
        };
      });
    }
    if (splitMethod === 'CUSTOM') {
      return selectedMemberIds.map((uid) => {
        const m = groupMembers.find((gm) => gm.userId === uid);
        return {
          userId: uid,
          name: m?.name || 'Member',
          amountPaise: parseAmountToPaise(customShares[uid] || '0'),
        };
      });
    }
    return calculateEqualSplit(totalPaise, selectedMemberIds).map((s) => {
      const m = groupMembers.find((gm) => gm.userId === s.userId);
      return {
        userId: s.userId,
        name: m?.name || 'Member',
        amountPaise: s.amountPaise,
      };
    });
  }, [
    totalPaise,
    selectedMemberIds,
    splitMethod,
    smartSplitItems,
    taxStr,
    serviceChargeStr,
    discountStr,
    customShares,
    groupMembers,
  ]);

  const anomalyWarnings: ExpenseAnomalyWarning[] = useMemo(() => {
    if (!selectedGroupId || totalPaise <= 0) return [];
    return detectExpenseAnomalies(
      {
        groupId: selectedGroupId,
        title: expenseTitle.trim() || merchantName.trim(),
        merchantName: merchantName.trim() || null,
        amountPaise: totalPaise,
        currency: activeCurrency,
        category,
        dateIso: billDate || new Date().toISOString(),
        invoiceNumber: invoiceNumber.trim() || null,
      },
      groupHistory
    );
  }, [
    selectedGroupId,
    expenseTitle,
    merchantName,
    totalPaise,
    activeCurrency,
    category,
    billDate,
    invoiceNumber,
    groupHistory,
  ]);

  const validateBeforeConfirm = (): string | null => {
    const cleanTitle = expenseTitle.trim() || merchantName.trim();
    if (!cleanTitle) return 'Please enter an expense title or merchant name.';
    if (totalPaise <= 0) return 'Please enter a valid bill amount greater than ₹0.00.';
    if (!selectedGroupId || !selectedGroup) return 'Please select a group to attach this bill to.';
    if (groupMembers.length === 0) return 'Selected group has no active members.';
    if (!payerId) return 'Please select who paid the bill.';
    if (selectedMemberIds.length === 0) {
      return 'Please select at least one group member to split the bill with.';
    }
    if (splitMethod === 'CUSTOM') {
      const check = validateCustomSplit(
        totalPaise,
        finalSplits.map((s) => ({ userId: s.userId, amountPaise: s.amountPaise }))
      );
      if (!check.isValid) {
        return check.error || 'Custom split shares must sum exactly to the total bill amount.';
      }
    } else {
      const sum = finalSplits.reduce((acc, s) => acc + s.amountPaise, 0);
      if (sum !== totalPaise) {
        return 'Split calculation error — shares do not match total amount.';
      }
    }
    return null;
  };

  const handleOpenConfirmation = () => {
    const err = validateBeforeConfirm();
    if (err) {
      setValidationError(err);
      showToast(err, 'warning');
      return;
    }
    setValidationError(null);
    setConfirmOpen(true);
  };

  const handleConfirmSave = async () => {
    if (saveLockRef.current) return;
    const err = validateBeforeConfirm();
    if (err) {
      setConfirmOpen(false);
      setValidationError(err);
      return;
    }

    saveLockRef.current = true;
    setSaving(true);
    let savedAttachmentPath: string | null = null;

    try {
      const cleanTitle = (expenseTitle.trim() || merchantName.trim()).slice(0, 120);
      const payerObj = groupMembers.find((m) => m.userId === payerId);

      // 1. Persist untouched original receipt image/PDF into permanent app-managed directory
      let attachedDocumentData: {
        title: string;
        originalFilename: string;
        storagePath: string;
        mimeType: string;
        fileSizeBytes: number;
        category: 'FOOD' | 'HOTEL' | 'TRANSPORT' | 'TICKETS' | 'SHOPPING' | 'UTILITIES' | 'OTHER';
        notes?: string | null;
      } | null = null;

      if (attachmentUri) {
        const persisted = await BillAttachmentService.persistOriginalAttachment(
          attachmentUri,
          attachmentFileName || `bill_${Date.now()}.jpg`,
          attachmentMimeType || 'image/jpeg'
        );
        savedAttachmentPath = persisted.storagePath;
        attachedDocumentData = {
          title: cleanTitle,
          originalFilename: persisted.fileName,
          storagePath: persisted.storagePath,
          mimeType: persisted.mimeType,
          fileSizeBytes: persisted.fileSizeBytes,
          category: mapExpenseCategoryToDocCategory(category),
          notes: notes.trim() || (merchantName.trim() ? `Merchant: ${merchantName.trim()}` : null),
        };
      }

      // 2. Build ISO date string from YYYY-MM-DD (never invent billDate if user left empty — fallback to save timestamp only for DB sorting)
      let expenseDateIso = new Date().toISOString();
      if (billDate && /^\d{4}-\d{2}-\d{2}$/.test(billDate)) {
        const [y, m, d] = billDate.split('-').map(Number);
        expenseDateIso = new Date(y, m - 1, d, 12, 0, 0).toISOString();
      }

      const ocrMetadata = session
        ? {
            engine: session.parsedReceipt.ocrMeta.engine,
            processingTimeMs: session.parsedReceipt.ocrMeta.processingTimeMs,
            pageCount: session.parsedReceipt.ocrMeta.pageCount,
            overallConfidence: session.parsedReceipt.overallConfidence,
            overallConfidenceLevel: session.parsedReceipt.overallConfidenceLevel,
            gstin: session.parsedReceipt.gstin,
            paymentMethod: session.parsedReceipt.paymentMethod,
            isArithmeticVerified: session.parsedReceipt.isArithmeticVerified,
            source: session.asset.source,
            billDateDetected: session.parsedReceipt.billDate.value,
          }
        : null;

      // 3. Atomic SQLite transaction: expense + payment + splits + line items + document + activity
      const created = await api.createExpense({
        groupId: selectedGroupId,
        title: cleanTitle,
        amountPaise: totalPaise,
        currency: activeCurrency,
        category,
        date: expenseDateIso,
        payerId,
        payerName: payerObj?.name || 'You',
        participants: finalSplits.map((s) => s.userId),
        splitType: splitMethod === 'BY_ITEM' ? 'CUSTOM' : splitMethod,
        customSplits:
          splitMethod === 'CUSTOM' || splitMethod === 'BY_ITEM'
            ? finalSplits.map((s) => ({ userId: s.userId, amountPaise: s.amountPaise }))
            : undefined,
        notes: notes.trim() || undefined,
        receiptUrl: savedAttachmentPath,
        merchantName: merchantName.trim() || null,
        billTime: billTime.trim() || null,
        invoiceNumber: invoiceNumber.trim() || null,
        subtotalPaise: parseAmountToPaise(subtotalStr) || null,
        taxPaise: parseAmountToPaise(taxStr) || null,
        cgstPaise: parseAmountToPaise(cgstStr) || null,
        sgstPaise: parseAmountToPaise(sgstStr) || null,
        igstPaise: parseAmountToPaise(igstStr) || null,
        serviceChargePaise: parseAmountToPaise(serviceChargeStr) || null,
        discountPaise: parseAmountToPaise(discountStr) || null,
        ocrRawText: session?.parsedReceipt.rawText || null,
        ocrMetadataJson: ocrMetadata ? JSON.stringify(ocrMetadata) : null,
        ocrConfidence: session?.parsedReceipt.overallConfidence ?? null,
        scanSource: session?.asset.source || 'MANUAL',
        lineItems: smartSplitItems.map((li, idx) => ({
          name: li.name,
          quantity: li.quantity,
          unitPricePaise: li.unitPricePaise,
          totalPricePaise: li.totalPricePaise,
          confidence: session?.parsedReceipt.lineItems[idx]?.confidence ?? null,
          dietaryTag: li.tag,
          assignedUserIds: li.assignedUserIds.length > 0 ? li.assignedUserIds : null,
        })),
        attachedDocumentData,
      });

      // Clear recoverable pending scan session
      await clearScanSession();
      setConfirmOpen(false);
      showToast('Scanned bill added & balances updated!', 'success');

      // Navigate cleanly into the newly created expense breakdown
      if (created?.id) {
        router.replace(`/expenses/${created.id}` as any);
      } else {
        router.replace(`/groups/${selectedGroupId}` as any);
      }
    } catch (err: any) {
      // Roll back orphaned persisted receipt file if DB transaction failed!
      if (savedAttachmentPath) {
        await BillAttachmentService.removeFileSafely(savedAttachmentPath);
      }
      setConfirmOpen(false);
      Alert.alert(
        'Save Failed',
        err?.message || 'Unable to save expense. No partial record or orphaned file was left behind.'
      );
    } finally {
      setSaving(false);
      saveLockRef.current = false;
    }
  };

  if (loading) {
    return <Loading fullScreen message="Preparing review..." />;
  }

  if (!session) {
    return (
      <View style={[styles.emptyScreen, { backgroundColor: colors.background }]}>
        <MaterialCommunityIcons name="receipt-text-outline" size={48} color={colors.textSubtle} />
        <Text style={[styles.emptyTitle, { color: colors.text }]}>No Active Scan</Text>
        <Text style={[styles.emptySub, { color: colors.textMuted }]}>
          Capture or upload a bill first to review extracted OCR details.
        </Text>
        <Button
          title="Open Bill Scanner"
          size="lg"
          onPress={() => router.replace('/bill-scanner' as any)}
          style={{ marginTop: Spacing.lg }}
        />
      </View>
    );
  }

  const p = session.parsedReceipt;
  const payerName = groupMembers.find((m) => m.userId === payerId)?.name || 'Select payer';

  const uncertainBorder = (level: string) =>
    level === 'LOW' || level === 'NOT_DETECTED'
      ? colors.warning
      : colors.inputBorder;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      {/* Header */}
      <View
        style={[
          styles.header,
          { backgroundColor: colors.surface, borderBottomColor: colors.borderLight },
        ]}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.iconBtn}
          accessibilityLabel="Back to scanner"
        >
          <Feather name="arrow-left" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Review & Split Bill</Text>
        <TouchableOpacity
          onPress={() => {
            Alert.alert('Discard Scan?', 'Remove this scanned receipt review?', [
              { text: 'Keep Editing', style: 'cancel' },
              {
                text: 'Discard',
                style: 'destructive',
                onPress: async () => {
                  await clearScanSession();
                  router.replace('/(tabs)' as any);
                },
              },
            ]);
          }}
          style={styles.iconBtn}
        >
          <Feather name="trash-2" size={18} color={colors.negative} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* SECTION A — ORIGINAL BILL IMAGE PREVIEW */}
        <BillImagePreview
          uri={attachmentUri}
          fileName={attachmentFileName}
          mimeType={attachmentMimeType}
          fileSizeBytes={attachmentSizeBytes}
          qualityReport={session.asset.qualityReport}
          onRotate={handleRotateOriginal}
          rotating={rotating}
          onRetake={handleRetake}
          onReplace={handleReplaceImage}
          onRemove={handleRemoveImage}
        />

        {/* OCR Summary, Ambiguous Total Candidates, Line Items, Raw Text */}
        <OCRResultCard
          parsed={p}
          selectedTotalPaise={totalPaise}
          currency={activeCurrency}
          onSelectCandidate={handleSelectAmountCandidate}
        />

        {/* SECTION B — EDITABLE EXTRACTED FIELDS */}
        <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
          Extracted Details (Editable)
        </Text>

        <View
          style={[
            styles.formCard,
            { backgroundColor: colors.surface, borderColor: colors.borderLight },
          ]}
        >
          {/* Highlighted Total Amount Hero Field */}
          <View style={styles.fieldLabelRow}>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Total Payable Amount *
            </Text>
            <OCRConfidenceIndicator
              level={p.totalAmountPaise.confidenceLevel}
              compact
            />
          </View>
          <View
            style={[
              styles.totalAmountBox,
              {
                backgroundColor: colors.inputBg,
                borderColor:
                  p.isTotalAmbiguous || p.totalAmountPaise.confidenceLevel === 'LOW'
                    ? colors.warning
                    : p.totalAmountPaise.value
                    ? colors.primary
                    : colors.warning,
              },
            ]}
          >
            <Text style={[styles.currencyPrefix, { color: colors.primary }]}>
              {activeCurrency === 'INR' ? '₹' : '$'}
            </Text>
            <TextInput
              value={totalAmountStr}
              onChangeText={(t) => {
                setTotalAmountStr(t.replace(/[^0-9.]/g, ''));
                setValidationError(null);
              }}
              placeholder="0.00"
              placeholderTextColor={colors.placeholder}
              keyboardType="decimal-pad"
              style={[styles.totalAmountInput, { color: colors.text }]}
            />
          </View>

          {/* Merchant Name */}
          <View style={styles.fieldLabelRow}>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Merchant Name</Text>
            <OCRConfidenceIndicator level={p.merchantName.confidenceLevel} compact />
          </View>
          <TextInput
            value={merchantName}
            onChangeText={setMerchantName}
            placeholder="Restaurant, hotel, or store name"
            placeholderTextColor={colors.placeholder}
            style={[
              styles.input,
              {
                backgroundColor: colors.inputBg,
                borderColor: uncertainBorder(p.merchantName.confidenceLevel),
                color: colors.text,
              },
            ]}
          />

          {/* Expense Title */}
          <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginTop: Spacing.sm }]}>
            Expense Title *
          </Text>
          <TextInput
            value={expenseTitle}
            onChangeText={(t) => {
              setExpenseTitle(t);
              setValidationError(null);
            }}
            placeholder="e.g. Dinner at Fisherman's Wharf"
            placeholderTextColor={colors.placeholder}
            style={[
              styles.input,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.inputBorder,
                color: colors.text,
              },
            ]}
          />

          {/* Date & Time Row */}
          <View style={styles.rowTwo}>
            <View style={{ flex: 1.2 }}>
              <View style={styles.fieldLabelRow}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Bill Date</Text>
                <OCRConfidenceIndicator level={p.billDate.confidenceLevel} compact />
              </View>
              <TouchableOpacity
                onPress={() => setCalendarOpen(true)}
                style={[
                  styles.input,
                  styles.dateBtn,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: uncertainBorder(p.billDate.confidenceLevel),
                  },
                ]}
              >
                <Feather name="calendar" size={14} color={colors.primary} />
                <Text
                  style={{
                    color: billDate ? colors.text : colors.placeholder,
                    ...Typography.body,
                    fontSize: 13,
                  }}
                >
                  {billDate || 'Select date'}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={{ flex: 1 }}>
              <View style={styles.fieldLabelRow}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Bill Time</Text>
                <OCRConfidenceIndicator level={p.billTime.confidenceLevel} compact />
              </View>
              <TextInput
                value={billTime}
                onChangeText={setBillTime}
                placeholder="e.g. 08:45 PM"
                placeholderTextColor={colors.placeholder}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.inputBorder,
                    color: colors.text,
                    fontSize: 13,
                  },
                ]}
              />
            </View>
          </View>

          {/* Invoice Number */}
          <View style={[styles.fieldLabelRow, { marginTop: Spacing.sm }]}>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Invoice / Receipt No.
            </Text>
            <OCRConfidenceIndicator level={p.invoiceNumber.confidenceLevel} compact />
          </View>
          <TextInput
            value={invoiceNumber}
            onChangeText={setInvoiceNumber}
            placeholder="Optional invoice number"
            placeholderTextColor={colors.placeholder}
            style={[
              styles.input,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.inputBorder,
                color: colors.text,
              },
            ]}
          />

          {/* Expandable Tax / Subtotal / Discount Breakdown */}
          <TouchableOpacity
            onPress={() => setShowTaxDetails((prev) => !prev)}
            style={[styles.taxToggle, { borderTopColor: colors.borderLight }]}
          >
            <Text style={[styles.taxToggleText, { color: colors.primary }]}>
              {showTaxDetails ? 'Hide' : 'Show'} Subtotal, GST, Discount & Charges
            </Text>
            <Feather
              name={showTaxDetails ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={colors.primary}
            />
          </TouchableOpacity>

          {showTaxDetails && (
            <View style={styles.taxGrid}>
              <View style={styles.rowTwo}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Subtotal</Text>
                  <TextInput
                    value={subtotalStr}
                    onChangeText={(t) => setSubtotalStr(t.replace(/[^0-9.]/g, ''))}
                    placeholder="—"
                    placeholderTextColor={colors.placeholder}
                    keyboardType="decimal-pad"
                    style={[styles.inputSmall, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>GST / Tax Total</Text>
                  <TextInput
                    value={taxStr}
                    onChangeText={(t) => setTaxStr(t.replace(/[^0-9.]/g, ''))}
                    placeholder="—"
                    placeholderTextColor={colors.placeholder}
                    keyboardType="decimal-pad"
                    style={[styles.inputSmall, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                  />
                </View>
              </View>

              <View style={[styles.rowTwo, { marginTop: 8 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>CGST</Text>
                  <TextInput
                    value={cgstStr}
                    onChangeText={(t) => setCgstStr(t.replace(/[^0-9.]/g, ''))}
                    placeholder="—"
                    placeholderTextColor={colors.placeholder}
                    keyboardType="decimal-pad"
                    style={[styles.inputSmall, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>SGST</Text>
                  <TextInput
                    value={sgstStr}
                    onChangeText={(t) => setSgstStr(t.replace(/[^0-9.]/g, ''))}
                    placeholder="—"
                    placeholderTextColor={colors.placeholder}
                    keyboardType="decimal-pad"
                    style={[styles.inputSmall, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>IGST</Text>
                  <TextInput
                    value={igstStr}
                    onChangeText={(t) => setIgstStr(t.replace(/[^0-9.]/g, ''))}
                    placeholder="—"
                    placeholderTextColor={colors.placeholder}
                    keyboardType="decimal-pad"
                    style={[styles.inputSmall, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                  />
                </View>
              </View>

              <View style={[styles.rowTwo, { marginTop: 8 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Service Charge</Text>
                  <TextInput
                    value={serviceChargeStr}
                    onChangeText={(t) => setServiceChargeStr(t.replace(/[^0-9.]/g, ''))}
                    placeholder="—"
                    placeholderTextColor={colors.placeholder}
                    keyboardType="decimal-pad"
                    style={[styles.inputSmall, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>Discount</Text>
                  <TextInput
                    value={discountStr}
                    onChangeText={(t) => setDiscountStr(t.replace(/[^0-9.]/g, ''))}
                    placeholder="—"
                    placeholderTextColor={colors.placeholder}
                    keyboardType="decimal-pad"
                    style={[styles.inputSmall, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                  />
                </View>
              </View>
            </View>
          )}

          {/* Category Picker */}
          <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginTop: Spacing.md }]}>
            Category{' '}
            {p.suggestedCategory !== 'OTHER' ? `(Suggested: ${p.suggestedCategory.replace(/_/g, ' ')})` : ''}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catScroll}
          >
            {EXPENSE_CATEGORIES.map((cat) => {
              const active = category === cat.key;
              return (
                <TouchableOpacity
                  key={cat.key}
                  onPress={() => setCategory(cat.key)}
                  style={[
                    styles.catChip,
                    {
                      backgroundColor: active
                        ? colors.primary
                        : isDark
                        ? colors.surfaceAlt
                        : '#F1F5F9',
                    },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={cat.icon}
                    size={15}
                    color={active ? '#FFFFFF' : cat.color}
                  />
                  <Text
                    style={[
                      styles.catChipText,
                      { color: active ? '#FFFFFF' : colors.textSecondary },
                    ]}
                  >
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Notes */}
          <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginTop: Spacing.sm }]}>
            Notes (Optional)
          </Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            multiline
            placeholder="Add any extra notes or details..."
            placeholderTextColor={colors.placeholder}
            style={[
              styles.input,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.inputBorder,
                color: colors.text,
                minHeight: 62,
                textAlignVertical: 'top',
              },
            ]}
          />
        </View>

        {/* SECTION C — GROUP SELECTION (LIVE SQLITE) */}
        <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
          Select Group *
        </Text>
        <View style={{ marginBottom: Spacing.md }}>
          <GroupSelector
            groups={groups}
            selectedGroupId={selectedGroupId}
            onSelectGroup={handleSelectGroup}
            onCreateGroup={() => router.push('/groups/new' as any)}
          />
        </View>

        {/* SECTION D — MEMBER MULTI-SELECT & PAYER */}
        {selectedGroup && (
          <>
            <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
              Payer & Participating Members *
            </Text>
            <View
              style={[
                styles.formCard,
                { backgroundColor: colors.surface, borderColor: colors.borderLight },
              ]}
            >
              <MemberMultiSelector
                members={groupMembers}
                selectedMemberIds={selectedMemberIds}
                payerId={payerId}
                currentUserId={user?.id}
                onToggleMember={handleToggleMember}
                onSelectAll={handleSelectAllMembers}
                onClearSelection={handleClearMembers}
                onSelectPayer={(uid) => {
                  setPayerId(uid);
                  setValidationError(null);
                }}
              />
            </View>

            {/* SECTION E — LIVE SPLIT PREVIEW (EXACT PAISE) */}
            <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
              Expense Split Preview
            </Text>
            {smartSplitItems.length > 0 && selectedMemberIds.length > 0 ? (
              <TouchableOpacity
                onPress={() =>
                  setSplitMethod((prev) => (prev === 'BY_ITEM' ? 'EQUAL' : 'BY_ITEM'))
                }
                activeOpacity={0.8}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 12,
                  borderRadius: 12,
                  marginBottom: 10,
                  backgroundColor:
                    splitMethod === 'BY_ITEM'
                      ? colors.primary
                      : isDark
                      ? 'rgba(99, 102, 241, 0.16)'
                      : '#EEF2FF',
                  borderWidth: 1,
                  borderColor: splitMethod === 'BY_ITEM' ? colors.primary : '#C7D2FE',
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <Feather
                    name="layers"
                    size={16}
                    color={splitMethod === 'BY_ITEM' ? '#FFFFFF' : colors.primary}
                  />
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '700',
                      color: splitMethod === 'BY_ITEM' ? '#FFFFFF' : colors.text,
                    }}
                  >
                    {splitMethod === 'BY_ITEM'
                      ? 'Smart Line-Item Split Active (Tap to switch back)'
                      : `Split ${smartSplitItems.length} items individually (Veg / Non-Veg / Drinks)`}
                  </Text>
                </View>
                <Feather
                  name={splitMethod === 'BY_ITEM' ? 'check-circle' : 'chevron-right'}
                  size={16}
                  color={splitMethod === 'BY_ITEM' ? '#FFFFFF' : colors.primary}
                />
              </TouchableOpacity>
            ) : null}

            <View style={{ marginBottom: Spacing.md }}>
              {splitMethod === 'BY_ITEM' && smartSplitItems.length > 0 ? (
                <LineItemSmartSplitter
                  items={smartSplitItems}
                  members={groupMembers}
                  selectedMemberIds={selectedMemberIds}
                  grandTotalPaise={totalPaise}
                  taxPaise={parseAmountToPaise(taxStr) || 0}
                  serviceChargePaise={parseAmountToPaise(serviceChargeStr) || 0}
                  discountPaise={parseAmountToPaise(discountStr) || 0}
                  currency={activeCurrency}
                  onChangeItems={setSmartSplitItems}
                />
              ) : (
                <ExpenseSplitPreview
                  totalPaise={totalPaise}
                  currency={activeCurrency}
                  members={groupMembers}
                  selectedMemberIds={selectedMemberIds}
                  splitMethod={splitMethod === 'BY_ITEM' ? 'EQUAL' : splitMethod}
                  customShares={customShares}
                  onChangeSplitMethod={handleSplitMethodChange}
                  onChangeCustomShare={handleCustomShareChange}
                  onSplitEvenly={handleSplitEvenlyCustom}
                  onResetCustom={handleResetCustom}
                />
              )}
            </View>

            {/* Live Duplicate Bill & Anomaly Detector Banner */}
            <AnomalyWarningBanner
              warnings={anomalyWarnings}
              onViewExpense={(id) => router.push(`/expenses/${id}` as any)}
            />
          </>
        )}

        {/* Inline Validation Error */}
        {validationError && (
          <View
            style={[
              styles.errorBanner,
              { backgroundColor: colors.negativeMuted, borderColor: colors.negative + '55' },
            ]}
          >
            <Feather name="alert-circle" size={16} color={colors.negative} />
            <Text style={[styles.errorBannerText, { color: colors.negativeText }]}>
              {validationError}
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Sticky Bottom Action Bar */}
      <View
        style={[
          styles.stickyFooter,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.borderLight,
            paddingBottom: Math.max(insets.bottom, 14) + 12,
          },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.footerSub, { color: colors.textMuted }]}>
            {selectedMemberIds.length > 0
              ? `Split among ${selectedMemberIds.length}`
              : 'No members selected'}
          </Text>
          <Text style={[styles.footerTotal, { color: colors.text }]}>
            {formatCurrency(totalPaise, activeCurrency)}
          </Text>
        </View>
        <Button
          title="Review & Confirm"
          size="md"
          rightIcon={<Feather name="arrow-right" size={16} color="#FFFFFF" />}
          onPress={handleOpenConfirmation}
          style={{ paddingHorizontal: Spacing.lg }}
        />
      </View>

      {/* Date Picker Modal */}
      <CalendarPickerModal
        visible={calendarOpen}
        title="Select Bill Date"
        initialDate={billDate || undefined}
        onSelectDate={(iso) => setBillDate(iso)}
        onClose={() => setCalendarOpen(false)}
      />

      {/* Final Confirmation Modal */}
      <ScanConfirmationModal
        visible={confirmOpen}
        merchantName={merchantName.trim()}
        expenseTitle={expenseTitle.trim() || merchantName.trim()}
        totalPaise={totalPaise}
        currency={activeCurrency}
        billDate={billDate}
        billTime={billTime}
        groupName={selectedGroup?.name || ''}
        payerName={payerName}
        categoryKey={category}
        splitMethod={splitMethod === 'BY_ITEM' ? 'CUSTOM' : splitMethod}
        splits={finalSplits}
        notes={notes}
        imageUri={attachmentUri}
        mimeType={attachmentMimeType}
        saving={saving}
        onEdit={() => setConfirmOpen(false)}
        onConfirm={handleConfirmSave}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingTop: 52,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
  },
  iconBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...Typography.h3,
    fontSize: 17,
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: 120,
  },
  sectionHeader: {
    ...Typography.caption,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: Spacing.xs,
    marginBottom: Spacing.xs + 2,
    paddingHorizontal: 2,
  },
  formCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...Shadows.sm,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  fieldLabel: {
    ...Typography.caption,
    fontWeight: '600',
    marginBottom: 4,
  },
  totalAmountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    height: 56,
    marginBottom: Spacing.md,
  },
  currencyPrefix: {
    fontSize: 26,
    fontWeight: '800',
    marginRight: 8,
  },
  totalAmountInput: {
    flex: 1,
    fontSize: 28,
    fontWeight: '800',
    paddingVertical: 0,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: 10,
    ...Typography.body,
  },
  inputSmall: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 8,
    ...Typography.body,
    fontSize: 13.5,
  },
  dateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 42,
  },
  rowTwo: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  taxToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    paddingTop: Spacing.sm + 2,
    borderTopWidth: 1,
  },
  taxToggleText: {
    ...Typography.caption,
    fontWeight: '700',
  },
  taxGrid: {
    marginTop: Spacing.xs,
  },
  catScroll: {
    gap: 6,
    paddingVertical: 4,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.full,
  },
  catChipText: {
    ...Typography.caption,
    fontWeight: '600',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: Spacing.sm + 4,
    borderRadius: Radius.md,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  errorBannerText: {
    ...Typography.caption,
    fontWeight: '600',
    flex: 1,
  },
  stickyFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm + 4,
    paddingBottom: 28,
    borderTopWidth: 1,
    ...Shadows.lg,
  },
  footerSub: {
    ...Typography.tiny,
    fontWeight: '600',
  },
  footerTotal: {
    fontSize: 20,
    fontWeight: '800',
  },
  emptyScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  emptyTitle: {
    ...Typography.h2,
    marginTop: Spacing.md,
  },
  emptySub: {
    ...Typography.body,
    textAlign: 'center',
    marginTop: 6,
  },
});
