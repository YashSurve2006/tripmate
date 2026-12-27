import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { AddDocumentModal } from '../../src/components/common/AddDocumentModal';
import { DocumentItem } from '../../src/components/common/DocumentItem';
import { DocumentViewerModal } from '../../src/components/common/DocumentViewerModal';
import { PartialSettlementModal, SettlementMode } from '../../src/components/common/PartialSettlementModal';
import { useAuth } from '../../src/context/AuthContext';
import { Avatar } from '../../src/components/ui/Avatar';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { ConfirmationDialog } from '../../src/components/ui/ConfirmationDialog';
import { Loading } from '../../src/components/ui/Loading';
import { getExpenseCategoryMeta } from '../../src/constants/categories';
import { api } from '../../src/services/api';
import { GroupDocumentRow } from '../../src/services/database';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius, Shadows, Spacing, Typography } from '../../src/theme/tokens';
import { WhatsAppReminderModal } from '../../src/components/common/WhatsAppReminderModal';
import { formatCurrency } from '../../src/utils/finance';
import { buildExpenseSplitMessage } from '../../src/utils/whatsapp';

export default function ExpenseDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, isDark } = useTheme();

  const [expense, setExpense] = useState<any>(null);
  const [group, setGroup] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<GroupDocumentRow | null>(null);
  const [addDocVisible, setAddDocVisible] = useState(false);
  const [upiModalTarget, setUpiModalTarget] = useState<{
    fromId: string;
    fromName: string;
    toId: string;
    toName: string;
    toUpiId?: string | null;
    amountPaise: number;
  } | null>(null);

  // WhatsApp Reminder State
  const [whatsappModalVisible, setWhatsappModalVisible] = useState(false);
  const [whatsappTarget, setWhatsappTarget] = useState<{
    recipientName: string;
    memberUserId?: string;
    phoneNumber?: string;
    message: string;
  } | null>(null);

  const loadExpense = useCallback(async () => {
    if (!id) return;
    try {
      const data = await api.getExpenseById(id);
      setExpense(data);
      if (data?.groupId) {
        const [grp, mems] = await Promise.all([
          api.getGroupById(data.groupId),
          api.getGroupMembers(data.groupId, true),
        ]);
        setGroup(grp);
        setMembers(mems);
      }
    } catch (err) {
      console.warn('Failed to load expense details:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);


  useFocusEffect(
    useCallback(() => {
      loadExpense();
    }, [loadExpense])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadExpense();
  };

  const handleDeleteExpense = async () => {
    setDeleting(true);
    try {
      await api.deleteExpense(expense.id);
      Alert.alert('Deleted', 'Expense has been removed and balances recalculated.');
      router.back();
    } catch {
      Alert.alert('Error', 'Failed to delete expense.');
    } finally {
      setDeleting(false);
      setDeleteConfirmVisible(false);
    }
  };

  if (loading && !refreshing) {
    return <Loading fullScreen message="Loading expense details..." />;
  }

  if (!expense) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.borderLight }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Feather name="arrow-left" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Expense Details</Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={styles.errorBox}>
          <Feather name="alert-circle" size={48} color={colors.negative} />
          <Text style={[styles.errorTitle, { color: colors.text }]}>Expense Not Found</Text>
          <Text style={[styles.errorSub, { color: colors.textMuted }]}>
            This expense may have been deleted or settled.
          </Text>
          <Button title="Go Back" onPress={() => router.back()} style={{ marginTop: Spacing.md }} />
        </View>
      </View>
    );
  }

  const catMeta = getExpenseCategoryMeta(expense.category);
  const catIcon = catMeta.ionIcon;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.borderLight }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
          Expense Breakdown
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <TouchableOpacity
            onPress={() => router.push(`/add-expense?editExpenseId=${expense.id}` as any)}
            style={styles.deleteHeaderBtn}
            accessibilityLabel="Edit expense"
          >
            <Feather name="edit-2" size={19} color={colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setDeleteConfirmVisible(true)}
            style={styles.deleteHeaderBtn}
            accessibilityLabel="Delete expense"
          >
            <Feather name="trash-2" size={20} color={colors.negative} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 56 },
        ]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Main Hero Card */}
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: colors.surface,
              borderColor: catMeta.color + '40',
            },
          ]}
        >
          <View style={[styles.categoryCircle, { backgroundColor: catMeta.color + '1F' }]}>
            <Ionicons name={catIcon as any} size={30} color={catMeta.color} />
          </View>

          <Text style={[styles.expenseTitle, { color: colors.text }]}>{expense.title}</Text>
          <Text style={[styles.expenseAmount, { color: colors.text }]}>
            {formatCurrency(expense.amountPaise, expense.currency)}
          </Text>

          <View style={[styles.tagRow, { flexWrap: 'wrap', justifyContent: 'center' }]}>
            <Badge label={expense.category.replace(/_/g, ' ')} variant="primary" size="sm" />
            <Text style={[styles.dateText, { color: colors.textMuted }]}>
              {new Date(expense.date).toLocaleDateString('en-IN', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </Text>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                const msg = `Hi,\n\nHere are the details for "${expense.title}" in ${group?.name || 'TripMate'}:\nTotal Bill: ${formatCurrency(expense.amountPaise, expense.currency)}\nPaid by: ${expense.payerName}\nDate: ${new Date(expense.date).toLocaleDateString('en-IN')}\n\nSplit among ${expense.participantCount} members.`;
                setWhatsappTarget({
                  recipientName: 'Group Contact',
                  phoneNumber: '',
                  message: msg,
                });
                setWhatsappModalVisible(true);
              }}
              style={styles.heroWhatsAppBtn}
            >
              <Ionicons name="logo-whatsapp" size={13} color="#25D366" />
              <Text style={styles.heroWhatsAppBtnText}>Share Bill</Text>
            </TouchableOpacity>

            {(expense.currency || 'INR') === 'INR' && (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  const payerMember = (group?.members || []).find(
                    (m: any) => (m.userId || m.id) === expense.payerId
                  );
                  const mySplit = (expense.splits || []).find(
                    (s: any) => s.userId === user?.id
                  );
                  const nonPayerSplit = (expense.splits || []).find(
                    (s: any) => s.userId !== expense.payerId && s.amountPaise > 0
                  );
                  if (!expense.isCurrentUserPayer && mySplit && mySplit.amountPaise > 0) {
                    setUpiModalTarget({
                      fromId: user?.id || '',
                      fromName: user?.name || 'You',
                      toId: expense.payerId,
                      toName: expense.payerName || 'Payer',
                      toUpiId: payerMember?.upiId || null,
                      amountPaise: mySplit.amountPaise,
                    });
                  } else if (nonPayerSplit) {
                    const debtorMember = (group?.members || []).find(
                      (m: any) => (m.userId || m.id) === nonPayerSplit.userId
                    );
                    setUpiModalTarget({
                      fromId: nonPayerSplit.userId,
                      fromName: debtorMember?.name || nonPayerSplit.userName || 'Member',
                      toId: expense.payerId,
                      toName: expense.payerName || 'You',
                      toUpiId: payerMember?.upiId || user?.upiId || null,
                      amountPaise: nonPayerSplit.amountPaise,
                    });
                  } else {
                    router.push(`/groups/${expense.groupId}` as any);
                  }
                }}
                style={[styles.heroUpiBtn, { backgroundColor: colors.primaryMuted }]}
              >
                <MaterialCommunityIcons name="bank-transfer" size={14} color={colors.primary} />
                <Text style={[styles.heroUpiBtnText, { color: colors.primary }]}>UPI Pay</Text>
              </TouchableOpacity>
            )}
          </View>

          {expense.notes ? (
            <View style={[styles.notesContainer, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.notesText, { color: colors.textSecondary }]}>{expense.notes}</Text>
            </View>
          ) : null}
        </View>

        {/* Payer Section */}
        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>Paid By</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderLight }]}>
          <View style={styles.memberRow}>
            <Avatar name={expense.payerName} size="md" />
            <View style={styles.memberInfo}>
              <Text style={[styles.memberName, { color: colors.text }]}>{expense.payerName}</Text>
              <Text style={[styles.memberSub, { color: colors.textMuted }]}>Paid the full bill</Text>
            </View>
            <Text style={[styles.amountPaid, { color: colors.positive }]}>
              {formatCurrency(expense.amountPaise, expense.currency)}
            </Text>
          </View>
        </View>

        {/* Participants & Split Breakdown */}
        <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>
          Split Breakdown ({expense.participantCount} {expense.participantCount === 1 ? 'person' : 'people'})
        </Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderLight }]}>
          {expense.splits && expense.splits.length > 0 ? (
            expense.splits.map((s: any, idx: number) => (
              <View
                key={s.userId || idx}
                style={[
                  styles.splitRow,
                  idx < expense.splits.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: colors.borderLight,
                  },
                ]}
              >
                <Avatar name={s.userName} size="sm" />
                <View style={styles.splitInfo}>
                  <Text style={[styles.splitName, { color: colors.text }]}>{s.userName}</Text>
                  <Text style={[styles.splitType, { color: colors.textMuted }]}>
                    {s.splitType === 'EQUAL' ? 'Equal share' : 'Custom split'}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.xs }}>
                  <Text style={[styles.splitAmount, { color: colors.text }]}>
                    {formatCurrency(s.amountPaise, expense.currency)}
                  </Text>
                  {s.userId !== expense.payerId && s.amountPaise > 0 && (expense.currency || 'INR') === 'INR' && (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => {
                        const payerMember = (group?.members || []).find(
                          (m: any) => (m.userId || m.id) === expense.payerId
                        );
                        setUpiModalTarget({
                          fromId: s.userId,
                          fromName: s.userName || 'Member',
                          toId: expense.payerId,
                          toName: expense.payerName || 'Payer',
                          toUpiId: payerMember?.upiId || null,
                          amountPaise: s.amountPaise,
                        });
                      }}
                      style={[styles.splitUpiBtn, { backgroundColor: colors.primaryMuted }]}
                      accessibilityLabel="Pay or Settle via UPI"
                    >
                      <Text style={[styles.splitUpiBtnText, { color: colors.primary }]}>UPI</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => {
                      const memberData = members.find((m: any) => (m.userId || m.id) === s.userId);
                      const msg = buildExpenseSplitMessage({
                        recipientName: s.userName,
                        groupName: group?.name || 'TripMate Group',
                        expenseTitle: expense.title,
                        totalAmountPaise: expense.amountPaise,
                        userSharePaise: s.amountPaise,
                        payerName: expense.payerName,
                        currency: expense.currency,
                      });
                      setWhatsappTarget({
                        recipientName: s.userName,
                        memberUserId: s.userId,
                        phoneNumber: memberData?.phone || '',
                        message: msg,
                      });
                      setWhatsappModalVisible(true);
                    }}
                    style={styles.splitWhatsAppBtn}
                    accessibilityLabel="WhatsApp Split Reminder"
                  >
                    <Ionicons name="logo-whatsapp" size={16} color="#25D366" />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          ) : (
            <Text style={[styles.emptySplit, { color: colors.textMuted }]}>
              Split equally among participants ({formatCurrency(expense.userSharePaise, expense.currency)} each)
            </Text>
          )}
        </View>


        {/* OCR Scanned Bill Metadata & Tax / Item Breakdown */}
        {(expense.merchantName ||
          expense.invoiceNumber ||
          expense.billTime ||
          expense.subtotalPaise ||
          expense.taxPaise ||
          expense.discountPaise ||
          expense.serviceChargePaise ||
          (expense.lineItems && expense.lineItems.length > 0)) && (
          <>
            <Text style={[styles.sectionHeading, { color: colors.textSecondary }]}>
              Scanned Receipt Details
            </Text>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.borderLight },
              ]}
            >
              {expense.merchantName && (
                <View style={styles.ocrDetailRow}>
                  <Text style={[styles.ocrDetailLabel, { color: colors.textMuted }]}>Merchant</Text>
                  <Text style={[styles.ocrDetailValue, { color: colors.text }]}>{expense.merchantName}</Text>
                </View>
              )}
              {expense.billTime && (
                <View style={styles.ocrDetailRow}>
                  <Text style={[styles.ocrDetailLabel, { color: colors.textMuted }]}>Bill Time</Text>
                  <Text style={[styles.ocrDetailValue, { color: colors.text }]}>{expense.billTime}</Text>
                </View>
              )}
              {expense.invoiceNumber && (
                <View style={styles.ocrDetailRow}>
                  <Text style={[styles.ocrDetailLabel, { color: colors.textMuted }]}>Invoice No.</Text>
                  <Text style={[styles.ocrDetailValue, { color: colors.text }]}>{expense.invoiceNumber}</Text>
                </View>
              )}
              {expense.subtotalPaise ? (
                <View style={styles.ocrDetailRow}>
                  <Text style={[styles.ocrDetailLabel, { color: colors.textMuted }]}>Subtotal</Text>
                  <Text style={[styles.ocrDetailValue, { color: colors.text }]}>
                    {formatCurrency(expense.subtotalPaise, expense.currency)}
                  </Text>
                </View>
              ) : null}
              {expense.cgstPaise ? (
                <View style={styles.ocrDetailRow}>
                  <Text style={[styles.ocrDetailLabel, { color: colors.textMuted }]}>CGST</Text>
                  <Text style={[styles.ocrDetailValue, { color: colors.text }]}>
                    {formatCurrency(expense.cgstPaise, expense.currency)}
                  </Text>
                </View>
              ) : null}
              {expense.sgstPaise ? (
                <View style={styles.ocrDetailRow}>
                  <Text style={[styles.ocrDetailLabel, { color: colors.textMuted }]}>SGST</Text>
                  <Text style={[styles.ocrDetailValue, { color: colors.text }]}>
                    {formatCurrency(expense.sgstPaise, expense.currency)}
                  </Text>
                </View>
              ) : null}
              {expense.igstPaise ? (
                <View style={styles.ocrDetailRow}>
                  <Text style={[styles.ocrDetailLabel, { color: colors.textMuted }]}>IGST</Text>
                  <Text style={[styles.ocrDetailValue, { color: colors.text }]}>
                    {formatCurrency(expense.igstPaise, expense.currency)}
                  </Text>
                </View>
              ) : null}
              {expense.taxPaise && !expense.cgstPaise && !expense.sgstPaise && !expense.igstPaise ? (
                <View style={styles.ocrDetailRow}>
                  <Text style={[styles.ocrDetailLabel, { color: colors.textMuted }]}>GST / Tax</Text>
                  <Text style={[styles.ocrDetailValue, { color: colors.text }]}>
                    {formatCurrency(expense.taxPaise, expense.currency)}
                  </Text>
                </View>
              ) : null}
              {expense.serviceChargePaise ? (
                <View style={styles.ocrDetailRow}>
                  <Text style={[styles.ocrDetailLabel, { color: colors.textMuted }]}>Service Charge</Text>
                  <Text style={[styles.ocrDetailValue, { color: colors.text }]}>
                    {formatCurrency(expense.serviceChargePaise, expense.currency)}
                  </Text>
                </View>
              ) : null}
              {expense.discountPaise ? (
                <View style={styles.ocrDetailRow}>
                  <Text style={[styles.ocrDetailLabel, { color: colors.textMuted }]}>Discount</Text>
                  <Text style={[styles.ocrDetailValue, { color: colors.positive }]}>
                    -{formatCurrency(expense.discountPaise, expense.currency)}
                  </Text>
                </View>
              ) : null}

              {expense.lineItems && expense.lineItems.length > 0 && (
                <View style={[styles.ocrItemsSection, { borderTopColor: colors.borderLight }]}>
                  <Text style={[styles.ocrItemsHeading, { color: colors.textSecondary }]}>
                    Line Items ({expense.lineItems.length})
                  </Text>
                  {expense.lineItems.map((li: any) => (
                    <View key={li.id} style={styles.ocrItemRow}>
                      <Text style={[styles.ocrItemName, { color: colors.text }]} numberOfLines={1}>
                        {li.quantity && li.quantity !== 1 ? `${li.quantity}× ` : ''}
                        {li.name}
                      </Text>
                      <Text style={[styles.ocrItemPrice, { color: colors.text }]}>
                        {formatCurrency(li.totalPricePaise, expense.currency)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </>
        )}

        {/* Associated Receipts & Invoices */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionHeading, { color: colors.textSecondary, marginBottom: 0 }]}>
            Associated Receipts & Bills
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.xs }}>
            <Badge
              label={`${(expense.receipts || []).length}`}
              variant="neutral"
              size="sm"
            />
            <Button
              title="Attach Bill"
              size="sm"
              variant="outline"
              leftIcon={<Feather name="paperclip" size={13} color={colors.primary} />}
              onPress={() => setAddDocVisible(true)}
            />
          </View>
        </View>

        {expense.receipts && expense.receipts.length > 0 ? (
          <View style={{ marginTop: Spacing.sm }}>
            {expense.receipts.map((doc: GroupDocumentRow) => (
              <DocumentItem
                key={doc.id}
                document={doc}
                onPress={() => setSelectedDoc(doc)}
              />
            ))}
          </View>
        ) : (
          <View style={[styles.noDocsCard, { backgroundColor: colors.surface, borderColor: colors.borderLight }]}>
            <Feather name="file-text" size={24} color={colors.textSubtle} />
            <Text style={[styles.noDocsText, { color: colors.textMuted }]}>
              No receipt or invoice attached to this expense yet.
            </Text>
            <Button
              title="Upload / Attach Bill"
              size="sm"
              leftIcon={<Feather name="upload" size={14} color="#FFFFFF" />}
              onPress={() => setAddDocVisible(true)}
              style={{ marginTop: Spacing.sm }}
            />
          </View>
        )}
      </ScrollView>

      {/* Attach New Bill Linked Directly to This Expense */}
      <AddDocumentModal
        visible={addDocVisible}
        groupId={expense.groupId}
        defaultExpenseId={expense.id}
        groupExpenses={[
          {
            id: expense.id,
            title: expense.title,
            amountPaise: expense.amountPaise,
          },
        ]}
        onClose={() => setAddDocVisible(false)}
        onSave={async (docData) => {
          await api.createDocument({ ...docData, expenseId: docData.expenseId || expense.id });
          await loadExpense();
        }}
      />

      {/* Document Viewer Modal */}
      {selectedDoc && (
        <DocumentViewerModal
          visible={!!selectedDoc}
          document={selectedDoc}
          onClose={() => setSelectedDoc(null)}
          onDelete={async (docId) => {
            await api.deleteDocument(docId);
            loadExpense();
          }}
          onUpdate={async (docId, updates) => {
            await api.updateDocument(docId, updates);
            loadExpense();
          }}
        />
      )}

      {/* Delete Expense Dialog */}
      <ConfirmationDialog
        visible={deleteConfirmVisible}
        title="Delete Expense"
        message={`Are you sure you want to delete "${expense.title}"? Group member balances will be recalculated. Any attached receipts will remain preserved in the group repository.`}
        confirmText={deleting ? 'Deleting...' : 'Delete'}
        isDestructive
        onConfirm={handleDeleteExpense}
        onCancel={() => setDeleteConfirmVisible(false)}
      />

      {/* One-Click UPI Payment & Settlement Modal */}
      {upiModalTarget && (
        <PartialSettlementModal
          visible={!!upiModalTarget}
          payerName={upiModalTarget.fromName}
          payeeName={upiModalTarget.toName}
          payeeUpiId={upiModalTarget.toUpiId}
          groupName={group?.name}
          maxAmountPaise={upiModalTarget.amountPaise}
          currency={expense.currency || 'INR'}
          onClose={() => setUpiModalTarget(null)}
          onSubmit={async (amountPaise: number, mode: SettlementMode, note?: string) => {
            await api.createSettlement({
              groupId: expense.groupId,
              payerId: upiModalTarget.fromId,
              payeeId: upiModalTarget.toId,
              amountPaise,
              currency: expense.currency || 'INR',
              notes: note || `UPI settlement for "${expense.title}"`,
              status: mode === 'INSTANT' ? 'CONFIRMED' : 'PENDING',
            });
            setUpiModalTarget(null);
            await loadExpense();
            Alert.alert(
              mode === 'INSTANT' ? 'Payment Recorded' : 'Confirmation Requested',
              mode === 'INSTANT'
                ? 'Payment recorded and balances updated.'
                : 'Payment is pending recipient confirmation.'
            );
          }}
        />
      )}

      {/* WhatsApp Split Reminder Modal */}
      {whatsappTarget && (
        <WhatsAppReminderModal
          visible={whatsappModalVisible}
          title="WhatsApp Split Reminder"
          recipientName={whatsappTarget.recipientName}
          initialPhoneNumber={whatsappTarget.phoneNumber}
          defaultMessage={whatsappTarget.message}
          onClose={() => {
            setWhatsappModalVisible(false);
            setWhatsappTarget(null);
          }}
          onSavePhoneNumber={async (newPhone) => {
            if (whatsappTarget.memberUserId && expense.groupId) {
              await api.updateGroupMember(expense.groupId, whatsappTarget.memberUserId, { phone: newPhone });
              await loadExpense();
            }
          }}
        />
      )}
    </View>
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
    paddingHorizontal: Spacing.lg,
    paddingTop: 54,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
  },
  backBtn: {
    padding: 4,
  },
  deleteHeaderBtn: {
    padding: 4,
  },
  headerTitle: {
    ...Typography.h3,
    fontSize: 17,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: 40,
  },
  heroCard: {
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    alignItems: 'center',
    borderWidth: 1,
    marginBottom: Spacing.lg,
    ...Shadows.sm,
  },
  categoryCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  expenseTitle: {
    ...Typography.h2,
    textAlign: 'center',
    marginBottom: Spacing.xs,
  },
  expenseAmount: {
    ...Typography.currencyHero,
    fontSize: 32,
    marginBottom: Spacing.sm,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: 4,
  },
  dateText: {
    ...Typography.caption,
  },
  notesContainer: {
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.md,
    width: '100%',
  },
  notesText: {
    ...Typography.body,
    fontSize: 13,
    textAlign: 'center',
  },
  sectionHeading: {
    ...Typography.caption,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginBottom: Spacing.xs + 2,
    marginTop: Spacing.sm,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.md,
    marginBottom: Spacing.xs + 2,
  },
  card: {
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    marginBottom: Spacing.md,
    ...Shadows.sm,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  memberInfo: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  memberName: {
    ...Typography.bodyBold,
  },
  memberSub: {
    ...Typography.tiny,
    marginTop: 2,
  },
  amountPaid: {
    ...Typography.bodyBold,
    fontSize: 16,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm + 2,
  },
  splitInfo: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  splitName: {
    ...Typography.bodyBold,
    fontSize: 13,
  },
  splitType: {
    ...Typography.tiny,
    marginTop: 1,
  },
  splitAmount: {
    ...Typography.bodyBold,
    fontSize: 14,
  },
  emptySplit: {
    ...Typography.caption,
    textAlign: 'center',
    paddingVertical: Spacing.sm,
  },
  noDocsCard: {
    borderRadius: Radius.md,
    padding: Spacing.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.xs,
  },
  noDocsText: {
    ...Typography.caption,
    marginTop: Spacing.xs,
    textAlign: 'center',
  },
  errorBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  errorTitle: {
    ...Typography.h2,
    marginTop: Spacing.md,
  },
  errorSub: {
    ...Typography.body,
    marginTop: Spacing.xs,
    textAlign: 'center',
  },
  splitWhatsAppBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  heroWhatsAppBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    marginLeft: Spacing.xs,
    gap: 4,
  },
  heroWhatsAppBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  heroUpiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radius.full,
    gap: 4,
  },
  heroUpiBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  splitUpiBtn: {
    height: 28,
    paddingHorizontal: 8,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitUpiBtnText: {
    fontSize: 10,
    fontWeight: '800',
  },
  ocrDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
    gap: Spacing.md,
  },
  ocrDetailLabel: {
    ...Typography.caption,
  },
  ocrDetailValue: {
    ...Typography.caption,
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'right',
  },
  ocrItemsSection: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    gap: 5,
  },
  ocrItemsHeading: {
    ...Typography.tiny,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  ocrItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  ocrItemName: {
    ...Typography.caption,
    flex: 1,
  },
  ocrItemPrice: {
    ...Typography.caption,
    fontWeight: '600',
  },
});

