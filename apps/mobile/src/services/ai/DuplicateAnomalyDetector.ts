import { formatCurrency } from '../../utils/finance';
import { ExpenseAnomalyWarning } from './types';

export interface CandidateExpenseInput {
  groupId: string;
  title: string;
  merchantName?: string | null;
  amountPaise: number;
  currency?: string;
  category: string;
  dateIso: string; // YYYY-MM-DD or full ISO string
  invoiceNumber?: string | null;
  excludeExpenseId?: string | null;
}

export interface HistoricalExpenseSnapshot {
  id: string;
  groupId: string;
  title: string;
  merchantName?: string | null;
  amountPaise: number;
  category: string;
  date: string;
  invoiceNumber?: string | null;
}

function normalizeLabel(raw: string | null | undefined): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function labelsLookSimilar(a: string, b: string): boolean {
  const na = normalizeLabel(a);
  const nb = normalizeLabel(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 4 && nb.length >= 4 && (na.includes(nb) || nb.includes(na))) return true;

  // Token overlap Jaccard similarity >= 0.5
  const ta = new Set(na.split(' ').filter((t) => t.length >= 3));
  const tb = new Set(nb.split(' ').filter((t) => t.length >= 3));
  if (ta.size === 0 || tb.size === 0) return false;
  let common = 0;
  for (const tok of ta) {
    if (tb.has(tok)) common++;
  }
  const union = new Set([...ta, ...tb]).size;
  return union > 0 && common / union >= 0.5;
}

function parseMs(dateStr: string): number {
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? Date.now() : d.getTime();
}

/**
 * Pure offline duplicate & spending-spike detector.
 * Flags:
 * 1. Exact Invoice Number duplicates (strongest signal!)
 * 2. Possible Duplicate Bills (same amount ±₹1 within ±24h with similar merchant/title, or exact same amount within ±24h in same group)
 * 3. Unusual Spending Spikes (≥ 2.5× group category average when at least 3 prior expenses exist)
 */
export function detectExpenseAnomalies(
  candidate: CandidateExpenseInput,
  history: HistoricalExpenseSnapshot[]
): ExpenseAnomalyWarning[] {
  const warnings: ExpenseAnomalyWarning[] = [];
  if (!candidate.amountPaise || candidate.amountPaise <= 0) return warnings;

  const currency = candidate.currency || 'INR';
  const candidateMs = parseMs(candidate.dateIso);
  const candidateInvoice = (candidate.invoiceNumber || '').trim().toUpperCase();
  const groupHistory = history.filter(
    (h) => h.groupId === candidate.groupId && h.id !== candidate.excludeExpenseId
  );

  // 1. Exact Invoice Number match (across group history)
  if (candidateInvoice.length >= 3) {
    const invMatch = groupHistory.find(
      (h) => (h.invoiceNumber || '').trim().toUpperCase() === candidateInvoice
    );
    if (invMatch) {
      warnings.push({
        id: `dup-inv-${invMatch.id}`,
        type: 'INVOICE_DUPLICATE',
        severity: 'ALERT',
        title: 'Duplicate Invoice Number',
        message: `Invoice #${candidateInvoice} was already recorded as "${invMatch.title}" (${formatCurrency(invMatch.amountPaise, currency)}).`,
        relatedExpenseId: invMatch.id,
        relatedExpenseTitle: invMatch.title,
      });
    }
  }

  // 2. Duplicate amount + timeframe (+ merchant/title similarity)
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;
  if (warnings.length === 0) {
    const dupMatch = groupHistory.find((h) => {
      const amtDiff = Math.abs(h.amountPaise - candidate.amountPaise);
      if (amtDiff > 100) return false; // within ₹1 tolerance for round-off
      const timeDiff = Math.abs(parseMs(h.date) - candidateMs);
      const sameMerchantOrTitle =
        labelsLookSimilar(candidate.merchantName || '', h.merchantName || '') ||
        labelsLookSimilar(candidate.title, h.title) ||
        labelsLookSimilar(candidate.merchantName || '', h.title) ||
        labelsLookSimilar(candidate.title, h.merchantName || '');

      if (sameMerchantOrTitle && timeDiff <= ONE_DAY_MS * 2) return true;
      if (amtDiff === 0 && h.category === candidate.category && timeDiff <= ONE_DAY_MS) return true;
      return false;
    });

    if (dupMatch) {
      const sameDay = Math.abs(parseMs(dupMatch.date) - candidateMs) <= ONE_DAY_MS;
      warnings.push({
        id: `dup-bill-${dupMatch.id}`,
        type: 'POSSIBLE_DUPLICATE',
        severity: 'ALERT',
        title: 'Possible Duplicate Bill',
        message: `Looks similar to "${dupMatch.title}" (${formatCurrency(dupMatch.amountPaise, currency)}) recorded ${sameDay ? 'within 24 hours' : 'recently'}. Double-check before saving.`,
        relatedExpenseId: dupMatch.id,
        relatedExpenseTitle: dupMatch.title,
      });
    }
  }

  // 3. Unusual Spending Spike (category average when ≥ 3 prior expenses exist, else group average when ≥ 4)
  const categoryPeers = groupHistory.filter((h) => h.category === candidate.category && h.amountPaise > 0);
  const peerPool =
    categoryPeers.length >= 3
      ? { rows: categoryPeers, label: candidate.category.replace(/_/g, ' ').toLowerCase() }
      : groupHistory.length >= 4
      ? { rows: groupHistory.filter((h) => h.amountPaise > 0), label: 'group' }
      : null;

  if (peerPool && peerPool.rows.length > 0) {
    const avgPaise = Math.round(
      peerPool.rows.reduce((acc, r) => acc + r.amountPaise, 0) / peerPool.rows.length
    );
    if (avgPaise > 0 && candidate.amountPaise >= avgPaise * 2.5 && candidate.amountPaise - avgPaise >= 20000) {
      const multiplier = (candidate.amountPaise / avgPaise).toFixed(1);
      warnings.push({
        id: `spike-${candidate.category}-${candidate.amountPaise}`,
        type: 'UNUSUAL_SPIKE',
        severity: 'WARNING',
        title: `Unusually High (${multiplier}× avg)`,
        message: `${formatCurrency(candidate.amountPaise, currency)} is ${multiplier}× higher than your ${peerPool.label} average of ${formatCurrency(avgPaise, currency)}. Verify there isn't an extra digit or decimal error.`,
      });
    }
  }

  return warnings;
}
