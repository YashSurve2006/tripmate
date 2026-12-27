import { formatCurrency } from '../../utils/finance';
import { SmartSearchAnswer, SmartSearchIntent, SmartSearchQuery } from './types';

const CATEGORY_SYNONYMS: Array<{ category: string; regex: RegExp; chip: string }> = [
  {
    category: 'FOOD_AND_DRINK',
    regex: /\b(food|dinner|lunch|breakfast|brunch|meal|meals|cafe|coffee|drinks?|restaurant|snacks?|eating|biryani|pizza)\b/i,
    chip: 'Food & Drinks',
  },
  {
    category: 'ACCOMMODATION',
    regex: /\b(hotel|hotels|stay|stays|villa|resort|hostel|room|rooms|airbnb|oyo|lodge|accommodation)\b/i,
    chip: 'Stay & Hotels',
  },
  {
    category: 'TRANSPORT',
    regex: /\b(transport|travel|cab|taxi|uber|ola|auto|fuel|petrol|diesel|bus|train|metro|toll|parking)\b/i,
    chip: 'Transport',
  },
  {
    category: 'FLIGHTS',
    regex: /\b(flight|flights|airfare|airline|airport|indigo|air\s*india)\b/i,
    chip: 'Flights',
  },
  {
    category: 'GROCERIES',
    regex: /\b(grocery|groceries|dmart|supermarket|vegetables|fruits|mart)\b/i,
    chip: 'Groceries',
  },
  {
    category: 'SHOPPING',
    regex: /\b(shopping|shop|clothes|mall|buy|bought|purchase|store)\b/i,
    chip: 'Shopping',
  },
  {
    category: 'ENTERTAINMENT',
    regex: /\b(fun|entertainment|movie|movies|cinema|ticket|tickets|party|club|scuba|activity|activities)\b/i,
    chip: 'Entertainment',
  },
  {
    category: 'UTILITIES',
    regex: /\b(utilities|electricity|wifi|broadband|recharge|power|water\s*bill|gas\s*bill)\b/i,
    chip: 'Utilities',
  },
];

const STOP_WORDS = new Set([
  'show', 'find', 'list', 'get', 'all', 'the', 'for', 'and', 'with', 'from', 'was', 'did',
  'who', 'paid', 'pay', 'spent', 'spend', 'total', 'much', 'how', 'what', 'many', 'my', 'me',
  'our', 'in', 'on', 'at', 'of', 'to', 'by', 'is', 'are', 'over', 'above', 'more', 'than',
  'under', 'below', 'less', 'between', 'last', 'this', 'week', 'month', 'today', 'yesterday',
  'days', 'day', 'expense', 'expenses', 'bill', 'bills', 'trip', 'rs', 'inr', 'rupees',
]);

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Pure offline natural-language query parser.
 * Converts phrases like "food over 500 in Goa last week" or "who paid for hotel?"
 * into structured filters suitable for parameterized SQLite queries.
 */
export function parseSmartSearchQuery(
  rawQuery: string,
  knownGroupNames: string[] = [],
  knownMemberNames: string[] = [],
  now: Date = new Date()
): SmartSearchQuery {
  const raw = (rawQuery || '').trim();
  const lower = raw.toLowerCase();
  const chips: string[] = [];

  // 1. Detect Intent
  let intent: SmartSearchIntent = 'SEARCH';
  if (/\bwho\s+paid\b/i.test(lower)) {
    intent = 'WHO_PAID';
    chips.push('Who Paid');
  } else if (/\b(total|how\s+much|sum)\b/i.test(lower)) {
    intent = 'TOTAL_SPENT';
    chips.push('Total Spent');
  }

  // 2. Detect Categories
  const categories: string[] = [];
  for (const rule of CATEGORY_SYNONYMS) {
    if (rule.regex.test(lower)) {
      categories.push(rule.category);
      chips.push(rule.chip);
    }
  }

  // 3. Detect Amount Filters ("over 500", "> 1000", "under 300", "between 200 and 1000")
  let minAmountPaise: number | null = null;
  let maxAmountPaise: number | null = null;

  const betweenMatch = lower.match(/\bbetween\s+(?:₹|rs\.?\s*)?(\d+(?:,\d+)*(?:\.\d{1,2})?)\s+(?:and|to|-)\s+(?:₹|rs\.?\s*)?(\d+(?:,\d+)*(?:\.\d{1,2})?)/i);
  if (betweenMatch) {
    minAmountPaise = Math.round(parseFloat(betweenMatch[1].replace(/,/g, '')) * 100);
    maxAmountPaise = Math.round(parseFloat(betweenMatch[2].replace(/,/g, '')) * 100);
    chips.push(`₹${betweenMatch[1]}–₹${betweenMatch[2]}`);
  } else {
    const overMatch = lower.match(/(?:over|above|more\s+than|greater\s+than|>=|>)\s*(?:₹|rs\.?\s*)?(\d+(?:,\d+)*(?:\.\d{1,2})?)/i);
    if (overMatch) {
      minAmountPaise = Math.round(parseFloat(overMatch[1].replace(/,/g, '')) * 100);
      chips.push(`> ₹${overMatch[1]}`);
    }
    const underMatch = lower.match(/(?:under|below|less\s+than|<=|<)\s*(?:₹|rs\.?\s*)?(\d+(?:,\d+)*(?:\.\d{1,2})?)/i);
    if (underMatch) {
      maxAmountPaise = Math.round(parseFloat(underMatch[1].replace(/,/g, '')) * 100);
      chips.push(`< ₹${underMatch[1]}`);
    }
  }

  // 4. Detect Relative Date Range
  let dateFromIso: string | null = null;
  let dateToIso: string | null = null;

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (/\btoday\b/i.test(lower)) {
    dateFromIso = toIsoDate(today);
    dateToIso = toIsoDate(today);
    chips.push('Today');
  } else if (/\byesterday\b/i.test(lower)) {
    const y = new Date(today);
    y.setDate(today.getDate() - 1);
    dateFromIso = toIsoDate(y);
    dateToIso = toIsoDate(y);
    chips.push('Yesterday');
  } else if (/\b(last\s+week|past\s+week|last\s+7\s+days)\b/i.test(lower)) {
    const from = new Date(today);
    from.setDate(today.getDate() - 7);
    dateFromIso = toIsoDate(from);
    dateToIso = toIsoDate(today);
    chips.push('Last 7 days');
  } else if (/\bthis\s+week\b/i.test(lower)) {
    const from = new Date(today);
    const dow = today.getDay() === 0 ? 6 : today.getDay() - 1;
    from.setDate(today.getDate() - dow);
    dateFromIso = toIsoDate(from);
    dateToIso = toIsoDate(today);
    chips.push('This week');
  } else if (/\bthis\s+month\b/i.test(lower)) {
    const from = new Date(today.getFullYear(), today.getMonth(), 1);
    dateFromIso = toIsoDate(from);
    dateToIso = toIsoDate(today);
    chips.push('This month');
  } else if (/\blast\s+month\b/i.test(lower)) {
    const from = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const to = new Date(today.getFullYear(), today.getMonth(), 0);
    dateFromIso = toIsoDate(from);
    dateToIso = toIsoDate(to);
    chips.push('Last month');
  } else {
    const lastNDays = lower.match(/\blast\s+(\d{1,3})\s+days?\b/i);
    if (lastNDays) {
      const n = Math.min(365, parseInt(lastNDays[1], 10));
      const from = new Date(today);
      from.setDate(today.getDate() - n);
      dateFromIso = toIsoDate(from);
      dateToIso = toIsoDate(today);
      chips.push(`Last ${n} days`);
    }
  }

  // 5. Match Known Group Names
  let groupNameHint: string | null = null;
  for (const gName of knownGroupNames) {
    const clean = gName.trim().toLowerCase();
    if (clean.length >= 2 && lower.includes(clean)) {
      groupNameHint = gName;
      chips.push(`Group: ${gName}`);
      break;
    }
    // Check first meaningful word (e.g. "Goa" matches "Goa Adventure 2026")
    const firstWord = clean.split(/\s+/)[0];
    if (firstWord && firstWord.length >= 3 && new RegExp(`\\b${firstWord}\\b`, 'i').test(lower)) {
      groupNameHint = gName;
      chips.push(`Group: ${gName}`);
      break;
    }
  }

  // Fallback "in <group>" hint if no exact known group matched
  if (!groupNameHint) {
    const inMatch = raw.match(/\bin\s+([A-Za-z][A-Za-z0-9\s]{1,20}?)(?:\s+(?:last|this|today|yesterday|over|under|above|below|by)\b|\?|$)/i);
    if (inMatch) {
      const guess = inMatch[1].trim();
      if (!STOP_WORDS.has(guess.toLowerCase())) {
        groupNameHint = guess;
        chips.push(`In: ${guess}`);
      }
    }
  }

  // 6. Match Payer Name ("by Yash" or known member name)
  let payerNameHint: string | null = null;
  const byMatch = raw.match(/\b(?:paid\s+by|by)\s+([A-Za-z][A-Za-z0-9]{1,20})\b/i);
  if (byMatch && !STOP_WORDS.has(byMatch[1].toLowerCase())) {
    payerNameHint = byMatch[1];
    chips.push(`Paid by: ${byMatch[1]}`);
  } else {
    for (const mName of knownMemberNames) {
      const first = mName.trim().split(/\s+/)[0];
      if (first && first.length >= 3 && new RegExp(`\\b${first}\\b`, 'i').test(lower)) {
        payerNameHint = mName;
        chips.push(`Member: ${first}`);
        break;
      }
    }
  }

  // 7. Extract residual free-text keywords (skip numbers, stop words, matched hints)
  const consumed = `${groupNameHint || ''} ${payerNameHint || ''}`.toLowerCase();
  const rawTokens = lower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const keywords = rawTokens.filter((tok) => {
    if (tok.length < 3) return false;
    if (/^\d+$/.test(tok)) return false;
    if (STOP_WORDS.has(tok)) return false;
    if (consumed.includes(tok)) return false;
    if (categories.length > 0 && CATEGORY_SYNONYMS.some((c) => c.regex.test(tok))) return false;
    return true;
  });

  return {
    rawQuery: raw,
    intent,
    categories: [...new Set(categories)],
    minAmountPaise,
    maxAmountPaise,
    groupNameHint,
    payerNameHint,
    dateFromIso,
    dateToIso,
    keywords: [...new Set(keywords)].slice(0, 4),
    chips: [...new Set(chips)],
  };
}

/**
 * Generates a concise natural-language answer summarizing matching SQLite expenses.
 */
export function buildSmartSearchAnswer(
  query: SmartSearchQuery,
  matches: Array<{
    title: string;
    amountPaise: number;
    currency?: string;
    payerName?: string;
  }>
): SmartSearchAnswer {
  const currency = matches[0]?.currency || 'INR';
  const totalPaise = matches.reduce((acc, e) => acc + (e.amountPaise || 0), 0);

  if (matches.length === 0) {
    return {
      headline: 'No matching expenses found',
      detail: 'Try a broader filter like "food", "last week", or a group name.',
      totalPaise: 0,
      matchCount: 0,
    };
  }

  if (query.intent === 'WHO_PAID') {
    const payerTotals: Record<string, number> = {};
    for (const m of matches) {
      const p = m.payerName || 'Unknown';
      payerTotals[p] = (payerTotals[p] || 0) + (m.amountPaise || 0);
    }
    const sorted = Object.entries(payerTotals).sort((a, b) => b[1] - a[1]);
    const summary = sorted
      .slice(0, 3)
      .map(([name, amt]) => `${name} (${formatCurrency(amt, currency)})`)
      .join(', ');
    return {
      headline: `${sorted[0][0]} paid ${formatCurrency(sorted[0][1], currency)}`,
      detail:
        sorted.length > 1
          ? `Across ${matches.length} matching expenses: ${summary}`
          : `${matches.length} matching expense${matches.length === 1 ? '' : 's'}`,
      totalPaise,
      matchCount: matches.length,
    };
  }

  return {
    headline: `${formatCurrency(totalPaise, currency)} across ${matches.length} expense${matches.length === 1 ? '' : 's'}`,
    detail:
      query.chips.length > 0
        ? `Filtered by: ${query.chips.join(' • ')}`
        : `Showing matches for "${query.rawQuery}"`,
    totalPaise,
    matchCount: matches.length,
  };
}
