export type ItemDietaryTag = 'VEG' | 'NON_VEG' | 'DRINKS' | 'DESSERT' | 'SHARED';

export interface SmartSplitItem {
  id: string;
  name: string;
  quantity: number;
  unitPricePaise: number | null;
  totalPricePaise: number;
  tag: ItemDietaryTag;
  assignedUserIds: string[]; // empty => shared across all selected members
}

export interface MemberItemizedShare {
  userId: string;
  itemsSubtotalPaise: number;
  taxSharePaise: number;
  serviceChargeSharePaise: number;
  discountSharePaise: number;
  adjustmentPaise: number;
  totalPaise: number;
  itemCount: number;
}

export interface ItemizedSplitResult {
  shares: MemberItemizedShare[];
  itemsSubtotalPaise: number;
  grandTotalPaise: number;
  isExactMatch: boolean;
}

export type AnomalySeverity = 'WARNING' | 'ALERT';

export interface ExpenseAnomalyWarning {
  id: string;
  type: 'POSSIBLE_DUPLICATE' | 'INVOICE_DUPLICATE' | 'UNUSUAL_SPIKE';
  severity: AnomalySeverity;
  title: string;
  message: string;
  relatedExpenseId?: string;
  relatedExpenseTitle?: string;
}

export type SmartSearchIntent = 'SEARCH' | 'WHO_PAID' | 'TOTAL_SPENT';

export interface SmartSearchQuery {
  rawQuery: string;
  intent: SmartSearchIntent;
  categories: string[];
  minAmountPaise: number | null;
  maxAmountPaise: number | null;
  groupNameHint: string | null;
  payerNameHint: string | null;
  dateFromIso: string | null;
  dateToIso: string | null;
  keywords: string[];
  chips: string[];
}

export interface SmartSearchAnswer {
  headline: string;
  detail: string;
  totalPaise: number;
  matchCount: number;
}

export interface RawCapturedNotification {
  id: string;
  packageName: string;
  title: string;
  text: string;
  postedAt: number; // epoch ms
}

export interface ParsedUpiNotification {
  amountPaise: number;
  merchant: string | null;
  paymentApp: string;
  referenceId: string | null;
  rawTitle: string;
  rawText: string;
  packageName: string;
  detectedAtIso: string;
}

export interface CapturedTransactionRow {
  id: string;
  source_package: string;
  raw_title: string;
  raw_text: string;
  amount_paise: number;
  merchant?: string | null;
  payment_app: string;
  transaction_ref?: string | null;
  detected_at: string;
  status: 'PENDING' | 'ADDED' | 'DISMISSED';
  linked_expense_id?: string | null;
}
