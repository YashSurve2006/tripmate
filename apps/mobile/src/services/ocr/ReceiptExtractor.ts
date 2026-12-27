import {
  AmountCandidate,
  ConfidenceLevel,
  ExtractedField,
  OcrBoundingBox,
  OcrLine,
  ReceiptLineItem,
} from './types';

export interface ReconstructedRow {
  text: string;
  confidence: number | null;
  boundingBox: OcrBoundingBox | null;
  segments: OcrLine[];
  index: number;
}

export function scoreToConfidenceLevel(score: number, hasValue: boolean): ConfidenceLevel {
  if (!hasValue) return 'NOT_DETECTED';
  if (score >= 0.78) return 'HIGH';
  if (score >= 0.45) return 'MEDIUM';
  return 'LOW';
}

export function makeField<T>(
  value: T | null,
  confidence: number,
  sourceText?: string,
  reason?: string
): ExtractedField<T> {
  const hasValue = value !== null && value !== undefined && (typeof value !== 'string' || value.trim().length > 0);
  const clamped = hasValue ? Math.max(0.05, Math.min(1, Number(confidence.toFixed(2)))) : 0;
  return {
    value: hasValue ? value : null,
    confidence: clamped,
    confidenceLevel: scoreToConfidenceLevel(clamped, hasValue),
    sourceText,
    reason,
  };
}

/**
 * Reconstructs visual reading rows from ML Kit bounding boxes.
 * Crucial for thermal receipts where label ("GRAND TOTAL") and value ("₹2,450.00")
 * are detected as separate text blocks on the same horizontal band.
 */
export function reconstructRows(lines: OcrLine[]): ReconstructedRow[] {
  if (lines.length === 0) return [];

  const withBoxes = lines.filter((l) => l.boundingBox !== null && l.text.trim().length > 0);
  const withoutBoxes = lines.filter((l) => l.boundingBox === null && l.text.trim().length > 0);

  // If most lines lack bounding boxes (e.g., plain text fallback or tests without boxes), keep natural order
  if (withBoxes.length < Math.ceil(lines.length * 0.5)) {
    return lines
      .filter((l) => l.text.trim().length > 0)
      .map((l, idx) => ({
        text: l.text.trim(),
        confidence: l.confidence,
        boundingBox: l.boundingBox,
        segments: [l],
        index: idx,
      }));
  }

  // Sort by vertical center first
  const sorted = [...withBoxes].sort((a, b) => {
    const ay = a.boundingBox!.top + a.boundingBox!.height / 2;
    const by = b.boundingBox!.top + b.boundingBox!.height / 2;
    return ay - by;
  });

  // Group into horizontal rows based on median line height tolerance
  const heights = sorted.map((l) => Math.max(1, l.boundingBox!.height)).sort((a, b) => a - b);
  const medianHeight = heights[Math.floor(heights.length / 2)] || 18;
  const rowTolerance = Math.max(medianHeight * 0.58, 8);

  const groups: OcrLine[][] = [];
  for (const line of sorted) {
    const box = line.boundingBox!;
    const cy = box.top + box.height / 2;

    let matchedGroup: OcrLine[] | null = null;
    for (let i = groups.length - 1; i >= Math.max(0, groups.length - 4); i--) {
      const g = groups[i];
      const avgCy =
        g.reduce((acc, item) => acc + item.boundingBox!.top + item.boundingBox!.height / 2, 0) /
        g.length;
      if (Math.abs(cy - avgCy) <= rowTolerance) {
        matchedGroup = g;
        break;
      }
    }

    if (matchedGroup) {
      matchedGroup.push(line);
    } else {
      groups.push([line]);
    }
  }

  const rows: ReconstructedRow[] = groups.map((segs, idx) => {
    segs.sort((a, b) => a.boundingBox!.left - b.boundingBox!.left);
    const text = segs.map((s) => s.text.trim()).filter(Boolean).join('  ');

    const confs = segs.map((s) => s.confidence).filter((c): c is number => c !== null && !isNaN(c));
    const avgConf = confs.length > 0 ? confs.reduce((a, b) => a + b, 0) / confs.length : null;

    const minLeft = Math.min(...segs.map((s) => s.boundingBox!.left));
    const minTop = Math.min(...segs.map((s) => s.boundingBox!.top));
    const maxRight = Math.max(...segs.map((s) => s.boundingBox!.left + s.boundingBox!.width));
    const maxBottom = Math.max(...segs.map((s) => s.boundingBox!.top + s.boundingBox!.height));

    return {
      text,
      confidence: avgConf,
      boundingBox: {
        left: minLeft,
        top: minTop,
        width: maxRight - minLeft,
        height: maxBottom - minTop,
      },
      segments: segs,
      index: idx,
    };
  });

  // Append any stray lines without boxes if present
  withoutBoxes.forEach((l) => {
    rows.push({
      text: l.text.trim(),
      confidence: l.confidence,
      boundingBox: null,
      segments: [l],
      index: rows.length,
    });
  });

  return rows;
}

// --- Pattern Detectors ---

const GSTIN_REGEX = /\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b/i;
const PHONE_LABEL_REGEX = /\b(PH|PHONE|TEL|MOB|MOBILE|CALL|CONTACT|WHATSAPP|CELL|TOLL\s*FREE)\b/i;
const EMAIL_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const URL_REGEX = /(https?:\/\/|www\.|\.(com|in|co\.in|org|net)\b)/i;
const FSSAI_REGEX = /\bFSSAI\b|\bLIC(?:ENSE)?\.?\s*NO\b/i;
const PAN_CIN_REGEX = /\b(PAN|CIN|TAN|HSN|SAC)\b/i;

const GENERIC_HEADER_NOISE = [
  /^tax\s*invoice$/i,
  /^retail\s*invoice$/i,
  /^cash\s*memo$/i,
  /^bill\s*of\s*supply$/i,
  /^invoice$/i,
  /^receipt$/i,
  /^credit\s*bill$/i,
  /^duplicate$/i,
  /^original$/i,
  /^customer\s*copy$/i,
  /^merchant\s*copy$/i,
  /^welcome(\s+to)?$/i,
  /^thank\s*you/i,
  /^visit\s*again/i,
  /^order\s*(no|number|#|id)?/i,
  /^table\s*(no|number|#)?/i,
  /^kot\b/i,
  /^server\b/i,
  /^cashier\b/i,
  /^waiter\b/i,
  /^steward\b/i,
  /^date\b/i,
  /^time\b/i,
  /^bill\s*(no|number|#|dt|date)/i,
  /^inv(oice)?\s*(no|number|#|dt|date)/i,
  /^gst\s*(in|no|number|reg)/i,
  /^gstin\b/i,
  /^reg(d|istration)?\s*no/i,
  /^sac\b/i,
  /^hsn\b/i,
  /^sr\.?\s*no/i,
  /^sl\.?\s*no/i,
  /^particulars/i,
  /^description/i,
  /^item(\s+name)?\s+qty/i,
  /^[*=\-_#.:\s]{3,}$/,
  /^\d+[\s\-/+()]*\d*$/,
];

const ADDRESS_KEYWORDS =
  /\b(road|rd\.?|street|st\.?|lane|marg|nagar|colony|sector|sec\.?|floor|flr|shop\s*no|plot\s*no|opp\.?|opposite|near|behind|beside|tower|plaza|complex|building|bldg|pin\s*[:\-]?\s*\d{6}|mumbai|delhi|new delhi|bengaluru|bangalore|pune|hyderabad|chennai|kolkata|goa|panaji|candolim|baga|calangute|jaipur|ahmedabad|surat|noida|gurgaon|gurugram|kochi|indore|lucknow|maharashtra|karnataka|gujarat|tamil\s*nadu|kerala|rajasthan|uttar\s*pradesh|haryana|telangana|west\s*bengal)\b/i;

export function extractGstin(rawText: string): string | null {
  const match = rawText.match(GSTIN_REGEX);
  if (match) return match[1].toUpperCase();
  // Try tolerant match near "GSTIN" label (OCR often swaps O/0, I/1)
  const near = rawText.match(/GSTIN?\s*[:\-]?\s*([A-Z0-9]{15})/i);
  if (near) return near[1].toUpperCase();
  return null;
}

export function extractCurrency(rawText: string): ExtractedField<string> {
  if (/₹|\bINR\b|\bRs\.?\s*\d|\bRupees?\b/i.test(rawText)) {
    const score = /₹|\bINR\b/i.test(rawText) ? 0.96 : 0.88;
    const match = rawText.match(/₹|\bINR\b|\bRs\.?\s*\d|\bRupees?\b/i);
    return makeField('INR', score, match?.[0]);
  }
  if (/\$|\bUSD\b/i.test(rawText)) {
    return makeField('USD', 0.82, rawText.match(/\$|\bUSD\b/i)?.[0]);
  }
  if (/€|\bEUR\b/i.test(rawText)) {
    return makeField('EUR', 0.82, rawText.match(/€|\bEUR\b/i)?.[0]);
  }
  if (/£|\bGBP\b/i.test(rawText)) {
    return makeField('GBP', 0.82, rawText.match(/£|\bGBP\b/i)?.[0]);
  }
  // Indian context cues (GST/CGST/SGST/UPI/FSSAI/India) indicate INR
  if (/\b(CGST|SGST|IGST|GSTIN|FSSAI|UPI|GPay|PhonePe|Paytm)\b/i.test(rawText)) {
    return makeField('INR', 0.72, 'GST/Indian receipt context');
  }
  return makeField<string>(null, 0, undefined, 'No explicit currency detected');
}

/**
 * Normalizes OCR-corrupted monetary text into integer paise.
 * Strictly guards against phone numbers, dates, GSTINs, PIN codes, and percentages.
 */
export function parseMoneyTokenToPaise(rawToken: string): number | null {
  if (!rawToken) return null;
  let token = rawToken.trim();

  // Reject percentages (e.g., "2.5%", "18%")
  if (token.includes('%')) return null;

  // Strip currency prefixes and trailing punctuation
  const hadCurrencySymbol = /^(₹|Rs\.?|INR|Re\.?|\$|€|£)/i.test(token);
  token = token
    .replace(/^(₹|Rs\.?|INR|Re\.?|\$|€|£)\s*/i, '')
    .replace(/\/-$/, '')
    .replace(/\s*(CR|DR|ONLY)\.?$/i, '')
    .replace(/^[:\-=\s]+/, '')
    .replace(/[:;,.\s]+$/, '')
    .trim();

  if (!token) return null;

  // Reject obvious non-money: dates, times, slashes, letters inside numeric string (except safe O/o/l/I)
  if (/[\/:@]/.test(token)) return null;

  // Mild OCR typo correction strictly on numeric-looking tokens
  let normalized = token;
  if (/^[\d,.\sOoIl]+$/.test(normalized)) {
    normalized = normalized
      .replace(/[Oo]/g, '0')
      .replace(/[Il]/g, '1')
      .replace(/\s+/g, '');
  }

  // Handle negative amounts like -50.00 or (50.00)
  let negative = false;
  if (normalized.startsWith('-')) {
    negative = true;
    normalized = normalized.slice(1);
  }

  // Strip commas cleanly
  const dotParts = normalized.split('.');
  if (dotParts.length > 2) {
    // Thermal receipts occasionally use dot as thousands separator or OCR extra dot
    return null;
  }

  const wholePart = dotParts[0].replace(/,/g, '');
  const fracPart = dotParts[1] ?? '';

  if (!/^\d+$/.test(wholePart)) return null;
  if (fracPart.length > 0 && !/^\d{1,2}$/.test(fracPart)) {
    // More than 2 decimals (e.g., fuel quantity 12.345L or rate 0.125)
    return null;
  }

  // Reject 6-digit PIN codes or 10+ digit phone/FSSAI/account numbers when there is no decimal and no currency symbol
  if (!fracPart && !hadCurrencySymbol) {
    if (wholePart.length >= 7) return null; // phone/FSSAI/order ID
    if (wholePart.length === 6 && !token.includes(',')) return null; // likely PIN code
  }
  if (wholePart.length > 8) return null; // > ₹10 crore unlikely for receipt

  const whole = parseInt(wholePart, 10);
  const frac = fracPart.length === 0 ? 0 : parseInt(fracPart.padEnd(2, '0'), 10);
  const paise = whole * 100 + frac;

  if (!Number.isSafeInteger(paise) || paise < 0) return null;
  return negative ? -paise : paise;
}

/**
 * Extracts monetary candidates from a line string, ignoring percentages, phone numbers,
 * GSTINs, invoice numbers, and dates. Returns them left-to-right.
 */
export function extractMonetaryNumbersFromLine(lineText: string): number[] {
  // Strip known non-money patterns first so their digits can't leak in
  const sanitized = lineText
    .replace(GSTIN_REGEX, ' ')
    .replace(/\b\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}\b/g, ' ') // dates
    .replace(/\b\d{1,2}:\d{2}(:\d{2})?\s*(AM|PM)?\b/gi, ' ') // times
    .replace(/@[ \t]{0,3}\d+(?:\.\d+)?[ \t]*%?/g, ' ') // tax rate e.g. @ 2.5% (must run BEFORE standalone % strip!)
    .replace(/\b\d+(?:\.\d+)?[ \t]*%/g, ' ') // percentages e.g. 2.5%, 18%
    .replace(/\b(\+?91[\s\-]?)?[6-9]\d{4}[\s\-]?\d{5}\b/g, ' ') // Indian mobile numbers
    .replace(/\b0\d{2,4}[\s\-]\d{6,8}\b/g, ' ') // Indian landlines
    .replace(/\b\d{14}\b/g, ' ') // FSSAI 14-digit
    .replace(/\b(GST|CGST|SGST|IGST|UTGST)\s*\d+(\.\d+)?\b/gi, ' ') // CGST 9
    .replace(/\b(BILL|INV|INVOICE|REC|RECEIPT|ORDER|KOT|TBL|TABLE|CHK|CHECK|POS|REF|TXN|ID)\s*(NO\.?|NUMBER|#)?\s*[:\-]?\s*[A-Z0-9\-\/]+\b/gi, ' ');

  const results: number[] = [];
  // Matches optional currency symbol + FULL comma-grouped OR plain integer + optional decimals (up to 4 so 3+ decimals like 12.345L are rejected as a whole token!)
  const moneyRegex =
    /(?:(?:₹|Rs\.?|INR|Re\.?|\$|€|£)\s*)?-?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d{1,4})?(?:\/-)?/gi;

  let m: RegExpExecArray | null;
  while ((m = moneyRegex.exec(sanitized)) !== null) {
    const raw = m[0].trim();
    // Skip tiny bare integers adjacent to letters unless currency-prefixed (e.g., "Table 4" or "2BHK")
    const before = sanitized.slice(Math.max(0, m.index - 1), m.index);
    const after = sanitized.slice(m.index + raw.length, m.index + raw.length + 1);
    if (/[A-Za-z]/.test(before) && !/(?:₹|Rs\.?|INR|\$|€|£)/i.test(raw)) {
      continue;
    }
    if (/[A-Za-z%]/.test(after) && !/\/-$/.test(raw)) {
      continue;
    }

    const paise = parseMoneyTokenToPaise(raw);
    if (paise !== null && paise >= 0) {
      results.push(paise);
    }
  }

  return results;
}

function cleanMerchantCandidate(text: string): string {
  return text
    .replace(/^(welcome\s+to|m\/s\.?|messrs\.?)\s+/i, '')
    .replace(/[*=_~#]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function extractMerchantName(
  rows: ReconstructedRow[],
  imageHeight: number
): ExtractedField<string> {
  if (rows.length === 0) {
    return makeField<string>(null, 0, undefined, 'No text rows available');
  }

  const topLimit = Math.min(rows.length, 10);
  let bestCandidate: { name: string; score: number; source: string; conf: number } | null = null;

  for (let i = 0; i < topLimit; i++) {
    const row = rows[i];
    const raw = row.text.trim();
    if (!raw || raw.length < 2 || raw.length > 65) continue;

    // Skip obvious non-merchant metadata lines
    if (
      GSTIN_REGEX.test(raw) ||
      PHONE_LABEL_REGEX.test(raw) ||
      EMAIL_REGEX.test(raw) ||
      URL_REGEX.test(raw) ||
      FSSAI_REGEX.test(raw) ||
      PAN_CIN_REGEX.test(raw)
    ) {
      continue;
    }

    if (GENERIC_HEADER_NOISE.some((re) => re.test(raw))) {
      continue;
    }

    // Reject phone numbers / dates / amounts
    if (/^\+?[\d\s\-()]{8,}$/.test(raw)) continue;
    if (/\b\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\b/.test(raw)) continue;
    if (/(subtotal|grand\s*total|amount\s*payable|cgst|sgst|igst|qty|rate|amount)/i.test(raw)) continue;

    const alphaChars = (raw.match(/[A-Za-z]/g) || []).length;
    const digitChars = (raw.match(/\d/g) || []).length;
    const noiseChars = (raw.match(/[^A-Za-z0-9\s&'.,\-()]/g) || []).length;
    const dotCount = (raw.match(/\./g) || []).length;
    if (alphaChars < 3 || digitChars > alphaChars) continue;
    if (noiseChars >= 3 || dotCount >= 4) continue;
    if (/^\.{2,}|\.{2,}$/.test(raw)) continue;

    const cleaned = cleanMerchantCandidate(raw);
    if (cleaned.length < 2) continue;

    // Score position, relative font height, address penalty, business cue bonus
    let score = 0.55;
    if (i === 0) score += 0.25;
    else if (i === 1) score += 0.18;
    else if (i === 2) score += 0.10;
    else if (i >= 5) score -= 0.18;

    // Penalize address lines
    if (ADDRESS_KEYWORDS.test(cleaned)) score -= 0.35;
    if (/\b\d{6}\b/.test(cleaned)) score -= 0.4; // PIN code
    if (cleaned.split(',').length >= 3) score -= 0.25;
    if (cleaned.length > 48) score -= 0.12;

    // Bonus for larger font height from ML Kit bounding boxes
    if (row.boundingBox && imageHeight > 0) {
      const heightRatio = row.boundingBox.height / imageHeight;
      if (heightRatio >= 0.032) score += 0.16;
      else if (heightRatio >= 0.022) score += 0.08;
    }

    // Bonus for business keywords
    if (
      /\b(restaurant|cafe|coffee|hotel|resort|villa|inn|lodge|bistro|kitchen|diner|bakery|bar|pub|brewery|dhaba|sweets|foods?|catering|supermarket|mart|dmart|store|emporium|pharmacy|chemist|petrol|fuel|station|motors|travels|airlines|cinema|pvr|inox|salon|spa)\b/i.test(
        cleaned
      )
    ) {
      score += 0.15;
    }

    // Bonus for title-case / uppercase branding
    if (cleaned === cleaned.toUpperCase() && cleaned.length >= 3 && cleaned.length <= 36) {
      score += 0.08;
    }

    // Penalize slogans / taglines
    if (/\b(taste of|authentic|best in|fresh|serving since|estd|since \d{4}|a unit of|prop\.?|pvt\.?\s*ltd\.?)\b/i.test(cleaned)) {
      if (/\bpvt\.?\s*ltd\.?|private limited\b/i.test(cleaned) && i <= 2) {
        score -= 0.02; // Often part of valid merchant name
      } else {
        score -= 0.18;
      }
    }

    const ocrConf = row.confidence ?? 0.8;
    const finalConf = Math.min(0.98, Math.max(0.2, score * (0.65 + 0.35 * ocrConf)));

    if (!bestCandidate || score > bestCandidate.score) {
      bestCandidate = {
        name: cleaned,
        score,
        source: raw,
        conf: finalConf,
      };
    }
  }

  if (!bestCandidate || bestCandidate.score < 0.32) {
    return makeField<string>(null, 0, undefined, 'Merchant name could not be identified confidently');
  }

  return makeField(
    bestCandidate.name,
    bestCandidate.conf,
    bestCandidate.source,
    bestCandidate.conf >= 0.78
      ? 'Top header business name detected'
      : 'Best header candidate — please verify'
  );
}

interface LabeledAmountMatch {
  amountPaise: number;
  sourceLine: string;
  label: string;
  score: number;
  ocrConfidence: number;
  rowIndex: number;
}

/**
 * Finds the rightmost valid monetary value on the current row, or — if this row
 * is a label-only row (common in wrapped scans) — checks the next row.
 */
function findAmountForLabelRow(
  rows: ReconstructedRow[],
  idx: number,
  labelPattern: RegExp
): { amountPaise: number; sourceLine: string; ocrConf: number; fromNextRow: boolean } | null {
  const row = rows[idx];
  // Extract text after the label match so numbers inside the label prefix don't interfere
  const match = row.text.match(labelPattern);
  const afterLabel = match ? row.text.slice((match.index ?? 0) + match[0].length) : row.text;

  const afterNums = extractMonetaryNumbersFromLine(afterLabel);
  if (afterNums.length > 0) {
    return {
      amountPaise: afterNums[afterNums.length - 1],
      sourceLine: row.text,
      ocrConf: row.confidence ?? 0.8,
      fromNextRow: false,
    };
  }

  // Fallback: check entire row if amount appeared before label (rare RTL/skew)
  const rowNums = extractMonetaryNumbersFromLine(row.text);
  if (rowNums.length > 0) {
    return {
      amountPaise: rowNums[rowNums.length - 1],
      sourceLine: row.text,
      ocrConf: row.confidence ?? 0.75,
      fromNextRow: false,
    };
  }

  // Next-row fallback for stacked thermal layout (e.g. "GRAND TOTAL\n₹2,450.00")
  if (idx + 1 < rows.length) {
    const nextRow = rows[idx + 1];
    const nextTrim = nextRow.text.trim();
    // Only take next row if it is mostly a single amount (not another labeled line)
    if (
      nextTrim.length <= 24 &&
      !/[a-z]{4,}/i.test(nextTrim.replace(/\b(INR|Rs\.?|CR|DR|ONLY)\b/gi, ''))
    ) {
      const nextNums = extractMonetaryNumbersFromLine(nextTrim);
      if (nextNums.length === 1) {
        return {
          amountPaise: nextNums[0],
          sourceLine: `${row.text} ${nextRow.text}`,
          ocrConf: Math.min(row.confidence ?? 0.78, nextRow.confidence ?? 0.78),
          fromNextRow: true,
        };
      }
    }
  }

  return null;
}

export interface AmountsExtractionResult {
  totalAmountPaise: ExtractedField<number>;
  subtotalPaise: ExtractedField<number>;
  taxPaise: ExtractedField<number>;
  cgstPaise: ExtractedField<number>;
  sgstPaise: ExtractedField<number>;
  igstPaise: ExtractedField<number>;
  serviceChargePaise: ExtractedField<number>;
  discountPaise: ExtractedField<number>;
  roundOffPaise: ExtractedField<number>;
  totalCandidates: AmountCandidate[];
  isTotalAmbiguous: boolean;
  reconciliationWarning: string | null;
  isArithmeticVerified: boolean;
  paymentMethod: string | null;
}

export function extractAmounts(rows: ReconstructedRow[], rawText: string): AmountsExtractionResult {
  const grandTotalMatches: LabeledAmountMatch[] = [];
  const paymentTotalMatches: LabeledAmountMatch[] = [];
  const subtotalMatches: LabeledAmountMatch[] = [];
  const cgstMatches: LabeledAmountMatch[] = [];
  const sgstMatches: LabeledAmountMatch[] = [];
  const igstMatches: LabeledAmountMatch[] = [];
  const totalTaxMatches: LabeledAmountMatch[] = [];
  const genericTaxMatches: LabeledAmountMatch[] = [];
  const serviceChargeMatches: LabeledAmountMatch[] = [];
  const discountMatches: LabeledAmountMatch[] = [];
  const roundOffMatches: LabeledAmountMatch[] = [];

  let paymentMethod: string | null = null;
  let hasChangeLine = false;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const line = row.text;
    const upper = line.toUpperCase();
    const posRatio = rows.length > 1 ? i / (rows.length - 1) : 1;

    // Detect payment method (metadata only — never blindly treat as total)
    if (/\b(UPI|GPAY|GOOGLE\s*PAY|PHONEPE|PAYTM|BHIM)\b/i.test(line)) {
      paymentMethod = paymentMethod || 'UPI';
    } else if (/\b(CREDIT\s*CARD|DEBIT\s*CARD|VISA|MASTERCARD|RUPAY|POS|CARD\s*PAYMENT)\b/i.test(line)) {
      paymentMethod = paymentMethod || 'CARD';
    } else if (/\b(CASH\s*RECEIVED|CASH\s*TENDERED|PAID\s*BY\s*CASH|^CASH\b)\b/i.test(line)) {
      paymentMethod = paymentMethod || 'CASH';
    }

    if (/\b(CHANGE|BAL(?:ANCE)?\s*RETURN(?:ED)?|CASH\s*BACK|REFUND)\b/i.test(line)) {
      hasChangeLine = true;
      continue;
    }

    // Ignore savings/discount lines from being classified as totals
    const isDiscountLine =
      /\b(DISCOUNT|DISC\.?|PROMO|COUPON|YOU\s*SAVED?|TOTAL\s*SAVINGS?|SAVINGS?|LESS\s*:|OFFER\s*DISC|LOYALTY\s*PTS?)\b/i.test(
        line
      );

    if (isDiscountLine) {
      const m = findAmountForLabelRow(
        rows,
        i,
        /\b(TOTAL\s*SAVINGS?|YOU\s*SAVED?|DISCOUNT|DISC\.?|PROMO|COUPON|SAVINGS?|LESS)\b/i
      );
      if (m && m.amountPaise > 0) {
        discountMatches.push({
          amountPaise: Math.abs(m.amountPaise),
          sourceLine: m.sourceLine,
          label: 'DISCOUNT',
          score: /DISCOUNT|DISC\.?/i.test(line) ? 0.9 : 0.72,
          ocrConfidence: m.ocrConf,
          rowIndex: i,
        });
      }
      continue;
    }

    // Round off
    if (/\b(ROUND(?:ED)?\s*OFF|ROUNDOFF|ROUNDING|R\.?\/?OFF)\b/i.test(line)) {
      const m = findAmountForLabelRow(rows, i, /\b(ROUND(?:ED)?\s*OFF|ROUNDOFF|ROUNDING|R\.?\/?OFF)\b/i);
      if (m && Math.abs(m.amountPaise) <= 500) {
        // Check if minus sign precedes the number on the line
        const isNeg = /[-−]\s*(?:₹|Rs\.?|INR)?\s*\d/.test(line.slice(line.search(/round|r\.?\/?off/i)));
        roundOffMatches.push({
          amountPaise: isNeg ? -Math.abs(m.amountPaise) : m.amountPaise,
          sourceLine: m.sourceLine,
          label: 'ROUND OFF',
          score: 0.85,
          ocrConfidence: m.ocrConf,
          rowIndex: i,
        });
      }
      continue;
    }

    // CGST / SGST / UTGST / IGST
    const hasCgst = /\bCGST\b/i.test(line);
    const hasSgst = /\b(SGST|UTGST)\b/i.test(line);
    const hasIgst = /\bIGST\b/i.test(line);

    if (hasCgst && hasSgst) {
      // Both CGST & SGST printed on same row (rare summary line)
      const nums = extractMonetaryNumbersFromLine(line);
      if (nums.length >= 2) {
        cgstMatches.push({
          amountPaise: nums[0],
          sourceLine: line,
          label: 'CGST',
          score: 0.82,
          ocrConfidence: row.confidence ?? 0.78,
          rowIndex: i,
        });
        sgstMatches.push({
          amountPaise: nums[1],
          sourceLine: line,
          label: 'SGST',
          score: 0.82,
          ocrConfidence: row.confidence ?? 0.78,
          rowIndex: i,
        });
      }
      continue;
    }

    if (hasCgst) {
      const m = findAmountForLabelRow(rows, i, /\bCGST\b/i);
      if (m && m.amountPaise > 0) {
        cgstMatches.push({
          amountPaise: m.amountPaise,
          sourceLine: m.sourceLine,
          label: 'CGST',
          score: 0.92,
          ocrConfidence: m.ocrConf,
          rowIndex: i,
        });
      }
      continue;
    }

    if (hasSgst) {
      const m = findAmountForLabelRow(rows, i, /\b(SGST|UTGST)\b/i);
      if (m && m.amountPaise > 0) {
        sgstMatches.push({
          amountPaise: m.amountPaise,
          sourceLine: m.sourceLine,
          label: 'SGST',
          score: 0.92,
          ocrConfidence: m.ocrConf,
          rowIndex: i,
        });
      }
      continue;
    }

    if (hasIgst) {
      const m = findAmountForLabelRow(rows, i, /\bIGST\b/i);
      if (m && m.amountPaise > 0) {
        igstMatches.push({
          amountPaise: m.amountPaise,
          sourceLine: m.sourceLine,
          label: 'IGST',
          score: 0.92,
          ocrConfidence: m.ocrConf,
          rowIndex: i,
        });
      }
      continue;
    }

    // Total Tax / Total GST vs generic Tax
    if (/\b(TOTAL\s+GST|TOTAL\s+TAX|GST\s+TOTAL|TAX\s+TOTAL)\b/i.test(line)) {
      const m = findAmountForLabelRow(
        rows,
        i,
        /\b(TOTAL\s+GST|TOTAL\s+TAX|GST\s+TOTAL|TAX\s+TOTAL)\b/i
      );
      if (m && m.amountPaise > 0) {
        totalTaxMatches.push({
          amountPaise: m.amountPaise,
          sourceLine: m.sourceLine,
          label: 'TOTAL GST',
          score: 0.94,
          ocrConfidence: m.ocrConf,
          rowIndex: i,
        });
      }
      continue;
    }

    if (
      /\b(GST|VAT|TAX\s*AMOUNT|TAXES|SALES\s*TAX|LUXURY\s*TAX|CESS)\b/i.test(line) &&
      !/GSTIN|TAX\s*INVOICE|INCLUDING\s*(ALL\s*)?TAX|INCL\.?\s*TAX|EXCL\.?\s*TAX|TAXABLE|GST\s*NO|GST\s*REG/i.test(
        line
      )
    ) {
      const m = findAmountForLabelRow(rows, i, /\b(GST|VAT|TAX\s*AMOUNT|TAXES|SALES\s*TAX|CESS)\b/i);
      if (m && m.amountPaise > 0) {
        genericTaxMatches.push({
          amountPaise: m.amountPaise,
          sourceLine: m.sourceLine,
          label: 'TAX',
          score: 0.8,
          ocrConfidence: m.ocrConf,
          rowIndex: i,
        });
      }
      continue;
    }

    // Service / Delivery / Packaging Charges
    if (
      /\b(SERVICE\s*CH(?:AR)?G(?:E|ES)?|SVC\s*CH(?:AR)?G|S\.?\s*CHG|DELIVERY\s*CH(?:AR)?G(?:E|ES)?|PACK(?:AG)?ING\s*CH(?:AR)?G(?:E|ES)?|CONVENIENCE\s*FEE)\b/i.test(
        line
      )
    ) {
      const m = findAmountForLabelRow(
        rows,
        i,
        /\b(SERVICE\s*CH(?:AR)?G(?:E|ES)?|SVC\s*CH(?:AR)?G|S\.?\s*CHG|DELIVERY\s*CH(?:AR)?G(?:E|ES)?|PACK(?:AG)?ING\s*CH(?:AR)?G(?:E|ES)?|CONVENIENCE\s*FEE)\b/i
      );
      if (m && m.amountPaise > 0) {
        serviceChargeMatches.push({
          amountPaise: m.amountPaise,
          sourceLine: m.sourceLine,
          label: 'SERVICE CHARGE',
          score: 0.88,
          ocrConfidence: m.ocrConf,
          rowIndex: i,
        });
      }
      continue;
    }

    // Subtotal / Taxable value
    if (
      /\b(SUB[\s\-]?TOTAL|TAXABLE\s*(VALUE|AMT|AMOUNT)|ITEM\s*TOTAL|FOOD\s*TOTAL|BASE\s*AMOUNT|BASIC\s*AMOUNT)\b/i.test(
        line
      )
    ) {
      const m = findAmountForLabelRow(
        rows,
        i,
        /\b(SUB[\s\-]?TOTAL|TAXABLE\s*(VALUE|AMT|AMOUNT)|ITEM\s*TOTAL|FOOD\s*TOTAL|BASE\s*AMOUNT|BASIC\s*AMOUNT)\b/i
      );
      if (m && m.amountPaise > 0) {
        subtotalMatches.push({
          amountPaise: m.amountPaise,
          sourceLine: m.sourceLine,
          label: 'SUBTOTAL',
          score: /SUB[\s\-]?TOTAL/i.test(line) ? 0.94 : 0.82,
          ocrConfidence: m.ocrConf,
          rowIndex: i,
        });
      }
      continue;
    }

    // Ignore non-money total lines like "TOTAL QTY: 5", "TOTAL ITEMS: 3"
    if (/\bTOTAL\s*(QTY|QUANTITY|ITEMS?|PCS|PIECES|COUNT|UNITS?|GUESTS?|PAX|WEIGHT|WT)\b/i.test(line)) {
      continue;
    }

    // High-specificity Final Payable Total Labels
    const highSpecificityTotalRegex =
      /\b(GRAND\s*TOTAL|NET\s*PAYABLE|NET\s*AMOUNT|NET\s*TOTAL|AMOUNT\s*PAYABLE|AMT\s*PAYABLE|PAYABLE\s*AMOUNT|TOTAL\s*PAYABLE|TOTAL\s*DUE|BALANCE\s*DUE|FINAL\s*TOTAL|FINAL\s*AMOUNT|BILL\s*AMOUNT|BILL\s*TOTAL|INVOICE\s*TOTAL|INV\s*TOTAL|TOTAL\s*BILL|TO\s*PAY)\b/i;

    if (highSpecificityTotalRegex.test(line)) {
      const matchObj = line.match(highSpecificityTotalRegex)!;
      const m = findAmountForLabelRow(rows, i, highSpecificityTotalRegex);
      if (m && m.amountPaise > 0) {
        // Stronger bonus when near bottom of receipt
        const positionBonus = posRatio >= 0.45 ? 0.08 : -0.05;
        grandTotalMatches.push({
          amountPaise: m.amountPaise,
          sourceLine: m.sourceLine,
          label: matchObj[1].toUpperCase().replace(/\s+/g, ' '),
          score: 0.9 + positionBonus,
          ocrConfidence: m.ocrConf,
          rowIndex: i,
        });
      }
      continue;
    }

    // Medium-specificity generic TOTAL label (excluding SUBTOTAL/ITEM TOTAL/TOTAL TAX handled above)
    if (/\bTOTAL(?:\s*(?:AMOUNT|AMT|INR|RS\.?|₹))?\b/i.test(line)) {
      // Exclude table headers like "ITEM   QTY   RATE   TOTAL"
      if (/\b(ITEM|PARTICULARS|DESCRIPTION|DESC|QTY|RATE|PRICE|HSN|SAC)\b/i.test(line)) {
        continue;
      }
      const m = findAmountForLabelRow(rows, i, /\bTOTAL(?:\s*(?:AMOUNT|AMT|INR|RS\.?))?\b/i);
      if (m && m.amountPaise > 0) {
        const positionBonus = posRatio >= 0.55 ? 0.09 : posRatio >= 0.35 ? 0.02 : -0.15;
        grandTotalMatches.push({
          amountPaise: m.amountPaise,
          sourceLine: m.sourceLine,
          label: 'TOTAL',
          score: 0.72 + positionBonus,
          ocrConfidence: m.ocrConf,
          rowIndex: i,
        });
      }
      continue;
    }

    // Payment / Tendered lines (low priority fallback only — never beat Grand Total!)
    if (
      /\b(AMOUNT\s*PAID|PAID\s*AMOUNT|TOTAL\s*PAID|CASH|CARD|UPI|TENDERED|RECEIVED)\b/i.test(line) &&
      !upper.includes('CHANGE')
    ) {
      const m = findAmountForLabelRow(
        rows,
        i,
        /\b(AMOUNT\s*PAID|PAID\s*AMOUNT|TOTAL\s*PAID|CASH|CARD|UPI|TENDERED|RECEIVED)\b/i
      );
      if (m && m.amountPaise > 0) {
        const isExplicitPaid = /AMOUNT\s*PAID|PAID\s*AMOUNT|TOTAL\s*PAID/i.test(line);
        paymentTotalMatches.push({
          amountPaise: m.amountPaise,
          sourceLine: m.sourceLine,
          label: isExplicitPaid ? 'AMOUNT PAID' : 'TENDERED',
          score: isExplicitPaid ? 0.58 : 0.34,
          ocrConfidence: m.ocrConf,
          rowIndex: i,
        });
      }
    }
  }

  // Pick best secondary fields
  const pickBest = (list: LabeledAmountMatch[]) => {
    if (list.length === 0) return null;
    // Prefer higher score, then later row (totals usually at bottom)
    return [...list].sort((a, b) => b.score - a.score || b.rowIndex - a.rowIndex)[0];
  };

  const bestSubtotal = pickBest(subtotalMatches);
  const bestCgst = pickBest(cgstMatches);
  const bestSgst = pickBest(sgstMatches);
  const bestIgst = pickBest(igstMatches);
  const bestServiceCharge = pickBest(serviceChargeMatches);
  // Sum distinct discount rows if there are multiple? Usually pick best discount line (e.g. "Total Discount" over promo line)
  const bestDiscount = pickBest(discountMatches);
  const bestRoundOff = pickBest(roundOffMatches);

  // Combine tax carefully (avoid double-counting CGST+SGST + Total GST)
  const cgstVal = bestCgst?.amountPaise ?? 0;
  const sgstVal = bestSgst?.amountPaise ?? 0;
  const igstVal = bestIgst?.amountPaise ?? 0;
  const componentTaxSum = cgstVal + sgstVal + igstVal;

  let bestTax: LabeledAmountMatch | null = null;
  const bestTotalTax = pickBest(totalTaxMatches);
  const bestGenericTax = pickBest(genericTaxMatches);

  if (componentTaxSum > 0) {
    // Prefer exact component sum unless Total GST matches it closely
    const taxConf = Math.min(
      0.96,
      ((bestCgst?.ocrConfidence ?? 0.85) + (bestSgst?.ocrConfidence ?? 0.85)) / 2
    );
    bestTax = {
      amountPaise: componentTaxSum,
      sourceLine: [bestCgst?.sourceLine, bestSgst?.sourceLine, bestIgst?.sourceLine]
        .filter(Boolean)
        .join(' + '),
      label: igstVal > 0 && cgstVal === 0 ? 'IGST' : 'CGST + SGST',
      score: 0.94,
      ocrConfidence: taxConf,
      rowIndex: Math.max(bestCgst?.rowIndex ?? 0, bestSgst?.rowIndex ?? 0, bestIgst?.rowIndex ?? 0),
    };
  } else if (bestTotalTax) {
    bestTax = bestTotalTax;
  } else if (bestGenericTax) {
    bestTax = bestGenericTax;
  }

  // Build expected arithmetic total if we have subtotal
  let expectedTotalPaise: number | null = null;
  if (bestSubtotal) {
    expectedTotalPaise =
      bestSubtotal.amountPaise +
      (bestTax?.amountPaise ?? 0) +
      (bestServiceCharge?.amountPaise ?? 0) -
      (bestDiscount?.amountPaise ?? 0) +
      (bestRoundOff?.amountPaise ?? 0);
  }

  // Deduplicate & score Total candidates
  const candidateMap = new Map<number, AmountCandidate>();
  const allTotalSources = [
    ...grandTotalMatches,
    ...(grandTotalMatches.length === 0 ? paymentTotalMatches : paymentTotalMatches.filter((p) => p.label === 'AMOUNT PAID')),
  ];

  for (const m of allTotalSources) {
    let score = m.score;
    let isReconciled = false;

    // Crucial: Never confuse tax, subtotal-when-tax-exists, or discount with grand total
    if (bestTax && m.amountPaise === bestTax.amountPaise && bestSubtotal && bestSubtotal.amountPaise > bestTax.amountPaise) {
      score -= 0.45;
    }
    if (bestDiscount && m.amountPaise === bestDiscount.amountPaise && bestSubtotal && bestSubtotal.amountPaise > bestDiscount.amountPaise) {
      score -= 0.45;
    }
    if (bestSubtotal && m.amountPaise === bestSubtotal.amountPaise && bestTax && bestTax.amountPaise > 0 && !bestDiscount) {
      // If there's positive tax and no offsetting discount, total > subtotal
      score -= 0.25;
    }

    // Huge bonus if mathematically reconciled with subtotal + tax + serviceCharge - discount + roundOff!
    if (expectedTotalPaise !== null && expectedTotalPaise > 0) {
      const diff = Math.abs(m.amountPaise - expectedTotalPaise);
      if (diff <= 100) {
        // Exact match (or within ₹1.00 round-off)
        score += 0.28;
        isReconciled = true;
      } else if (diff <= 200) {
        score += 0.14;
        isReconciled = true;
      } else if (bestTax && bestTax.amountPaise > 0 && Math.abs(m.amountPaise - bestSubtotal!.amountPaise) <= 10) {
        score -= 0.2;
      }
    }

    // Penalize tendered cash if a change line exists and we already have a grand total candidate
    if (hasChangeLine && (m.label === 'TENDERED' || m.label === 'CASH')) {
      score -= 0.35;
    }

    // Combine with OCR confidence
    const conf = Math.min(0.99, Math.max(0.15, score * (0.72 + 0.28 * m.ocrConfidence)));

    const existing = candidateMap.get(m.amountPaise);
    if (!existing || score > existing.score) {
      candidateMap.set(m.amountPaise, {
        amountPaise: m.amountPaise,
        label: m.label,
        sourceLine: m.sourceLine,
        score: Number(score.toFixed(3)),
        confidence: Number(conf.toFixed(2)),
        isReconciled,
      });
    }
  }

  // Fallback: if NO labeled total exists anywhere, look ONLY at bottom-half currency-prefixed amounts (excluding tax/discount/subtotal/phones)
  if (candidateMap.size === 0) {
    const startIdx = Math.floor(rows.length * 0.45);
    for (let i = startIdx; i < rows.length; i++) {
      const row = rows[i];
      if (!/(?:₹|Rs\.?|INR|\$|€|£)/i.test(row.text)) continue;
      if (/\b(CHANGE|DISC|SAVED|CGST|SGST|IGST|GST|TAX|PHONE|TEL|MOB)\b/i.test(row.text)) continue;
      const nums = extractMonetaryNumbersFromLine(row.text);
      for (const n of nums) {
        if (n <= 0) continue;
        const isReconciled = expectedTotalPaise !== null && Math.abs(n - expectedTotalPaise) <= 100;
        const score = isReconciled ? 0.68 : 0.32;
        if (!candidateMap.has(n) || score > candidateMap.get(n)!.score) {
          candidateMap.set(n, {
            amountPaise: n,
            label: 'UNLABELED AMOUNT',
            sourceLine: row.text,
            score,
            confidence: isReconciled ? 0.68 : 0.34,
            isReconciled,
          });
        }
      }
    }
  }

  const totalCandidates = Array.from(candidateMap.values())
    .sort((a, b) => (b.isReconciled ? 1 : 0) - (a.isReconciled ? 1 : 0) || b.score - a.score)
    .slice(0, 5);

  // Determine ambiguity: two distinct high-scoring candidates close in score and > ₹1 apart
  let isTotalAmbiguous = false;
  let reconciliationWarning: string | null = null;
  let isArithmeticVerified = false;

  const topCandidate = totalCandidates[0] ?? null;
  if (topCandidate) {
    isArithmeticVerified = topCandidate.isReconciled;
    if (totalCandidates.length >= 2) {
      const second = totalCandidates[1];
      const diffPaise = Math.abs(topCandidate.amountPaise - second.amountPaise);
      const scoreGap = topCandidate.score - second.score;
      if (diffPaise > 100 && !topCandidate.isReconciled && scoreGap < 0.16) {
        isTotalAmbiguous = true;
        reconciliationWarning = `Multiple possible totals detected. Please confirm the final payable amount.`;
      }
    }
    if (
      expectedTotalPaise !== null &&
      expectedTotalPaise > 0 &&
      Math.abs(topCandidate.amountPaise - expectedTotalPaise) > 200
    ) {
      reconciliationWarning =
        reconciliationWarning ||
        `Subtotal + tax/charges - discount differs from the detected total. Please double-check the final amount.`;
    }
  }

  // Fallback check: raw text has no total at all
  const totalField = topCandidate
    ? makeField(
        topCandidate.amountPaise,
        topCandidate.isReconciled
          ? Math.max(topCandidate.confidence, 0.9)
          : isTotalAmbiguous
          ? Math.min(topCandidate.confidence, 0.62)
          : topCandidate.confidence,
        topCandidate.sourceLine,
        topCandidate.isReconciled
          ? `Verified against subtotal/tax (${topCandidate.label})`
          : isTotalAmbiguous
          ? 'Multiple possible totals found — please verify'
          : `Matched "${topCandidate.label}"`
      )
    : makeField<number>(null, 0, undefined, 'Final payable total could not be detected');

  // If subtotal wasn't explicitly labeled but we have total & tax, do NOT invent subtotal — keep empty!
  return {
    totalAmountPaise: totalField,
    subtotalPaise: bestSubtotal
      ? makeField(bestSubtotal.amountPaise, bestSubtotal.score * (0.72 + 0.28 * bestSubtotal.ocrConfidence), bestSubtotal.sourceLine)
      : makeField<number>(null, 0),
    taxPaise: bestTax
      ? makeField(bestTax.amountPaise, bestTax.score * (0.72 + 0.28 * bestTax.ocrConfidence), bestTax.sourceLine)
      : makeField<number>(null, 0),
    cgstPaise: bestCgst
      ? makeField(bestCgst.amountPaise, bestCgst.score * (0.72 + 0.28 * bestCgst.ocrConfidence), bestCgst.sourceLine)
      : makeField<number>(null, 0),
    sgstPaise: bestSgst
      ? makeField(bestSgst.amountPaise, bestSgst.score * (0.72 + 0.28 * bestSgst.ocrConfidence), bestSgst.sourceLine)
      : makeField<number>(null, 0),
    igstPaise: bestIgst
      ? makeField(bestIgst.amountPaise, bestIgst.score * (0.72 + 0.28 * bestIgst.ocrConfidence), bestIgst.sourceLine)
      : makeField<number>(null, 0),
    serviceChargePaise: bestServiceCharge
      ? makeField(
          bestServiceCharge.amountPaise,
          bestServiceCharge.score * (0.72 + 0.28 * bestServiceCharge.ocrConfidence),
          bestServiceCharge.sourceLine
        )
      : makeField<number>(null, 0),
    discountPaise: bestDiscount
      ? makeField(
          bestDiscount.amountPaise,
          bestDiscount.score * (0.72 + 0.28 * bestDiscount.ocrConfidence),
          bestDiscount.sourceLine
        )
      : makeField<number>(null, 0),
    roundOffPaise: bestRoundOff
      ? makeField(
          bestRoundOff.amountPaise,
          bestRoundOff.score * (0.72 + 0.28 * bestRoundOff.ocrConfidence),
          bestRoundOff.sourceLine
        )
      : makeField<number>(null, 0),
    totalCandidates,
    isTotalAmbiguous,
    reconciliationWarning,
    isArithmeticVerified,
    paymentMethod,
  };
}

// --- Date & Time Extraction ---

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 2000 || year > 2035) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function extractDateAndTime(rows: ReconstructedRow[]): {
  billDate: ExtractedField<string>;
  billTime: ExtractedField<string>;
} {
  let bestDate: { iso: string; score: number; source: string; conf: number } | null = null;
  let bestTime: { formatted: string; score: number; source: string; conf: number } | null = null;

  for (const row of rows) {
    const line = row.text;
    const hasDateLabel = /\b(DATE|DT\.?|DATED|BILL\s*DT|INV(?:OICE)?\s*DT)\b/i.test(line);
    const hasTimeLabel = /\b(TIME|TM\.?)\b/i.test(line);
    const ocrConf = row.confidence ?? 0.8;

    // 1. DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, DD/MM/YY (Indian default order!)
    const dmyRegex = /\b(\d{1,2})\s*[\/\-\.]\s*(\d{1,2})\s*[\/\-\.]\s*(\d{2,4})\b/g;
    let m: RegExpExecArray | null;
    while ((m = dmyRegex.exec(line)) !== null) {
      let day = parseInt(m[1], 10);
      let month = parseInt(m[2], 10);
      let year = parseInt(m[3], 10);
      if (year < 100) year += 2000;

      // Guard against MM/DD/YYYY only when month > 12 clearly indicates US format
      if (month > 12 && day <= 12) {
        const tmp = day;
        day = month;
        month = tmp;
      }

      if (isValidCalendarDate(year, month, day)) {
        const score = hasDateLabel ? 0.96 : 0.82;
        if (!bestDate || score > bestDate.score) {
          bestDate = {
            iso: toIsoDate(year, month, day),
            score,
            source: line,
            conf: score * (0.75 + 0.25 * ocrConf),
          };
        }
      }
    }

    // 2. YYYY-MM-DD (ISO)
    const ymdRegex = /\b(20\d{2})\s*[\/\-]\s*(\d{1,2})\s*[\/\-]\s*(\d{1,2})\b/g;
    while ((m = ymdRegex.exec(line)) !== null) {
      const year = parseInt(m[1], 10);
      const month = parseInt(m[2], 10);
      const day = parseInt(m[3], 10);
      if (isValidCalendarDate(year, month, day)) {
        const score = hasDateLabel ? 0.95 : 0.8;
        if (!bestDate || score > bestDate.score) {
          bestDate = {
            iso: toIsoDate(year, month, day),
            score,
            source: line,
            conf: score * (0.75 + 0.25 * ocrConf),
          };
        }
      }
    }

    // 3. DD Mon YYYY / DD Month YYYY / DD-Mon-YY
    const dMonYRegex =
      /\b(\d{1,2})(?:st|nd|rd|th)?[\s\-\/,]+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)[\s\-\/,]+(\d{2,4})\b/gi;
    while ((m = dMonYRegex.exec(line)) !== null) {
      const day = parseInt(m[1], 10);
      const month = MONTH_MAP[m[2].toLowerCase()];
      let year = parseInt(m[3], 10);
      if (year < 100) year += 2000;
      if (month && isValidCalendarDate(year, month, day)) {
        const score = hasDateLabel ? 0.97 : 0.9;
        if (!bestDate || score > bestDate.score) {
          bestDate = {
            iso: toIsoDate(year, month, day),
            score,
            source: line,
            conf: score * (0.75 + 0.25 * ocrConf),
          };
        }
      }
    }

    // 4. Mon DD, YYYY
    const monDYRegex =
      /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)[\s]+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/gi;
    while ((m = monDYRegex.exec(line)) !== null) {
      const month = MONTH_MAP[m[1].toLowerCase()];
      const day = parseInt(m[2], 10);
      const year = parseInt(m[3], 10);
      if (month && isValidCalendarDate(year, month, day)) {
        const score = hasDateLabel ? 0.97 : 0.89;
        if (!bestDate || score > bestDate.score) {
          bestDate = {
            iso: toIsoDate(year, month, day),
            score,
            source: line,
            conf: score * (0.75 + 0.25 * ocrConf),
          };
        }
      }
    }

    // --- Time extraction (12-hour & 24-hour) ---
    // 12-hour e.g. "08:45 PM", "8:45pm", "8.45 PM"
    const time12Regex = /\b(0?[1-9]|1[0-2])[:.](\d{2})(?::(\d{2}))?\s*(AM|PM)\b/gi;
    while ((m = time12Regex.exec(line)) !== null) {
      const hh = parseInt(m[1], 10);
      const mm = parseInt(m[2], 10);
      const mer = m[4].toUpperCase();
      if (mm >= 0 && mm <= 59) {
        const formatted = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${mer}`;
        const score = hasTimeLabel || hasDateLabel ? 0.95 : 0.86;
        if (!bestTime || score > bestTime.score) {
          bestTime = {
            formatted,
            score,
            source: line,
            conf: score * (0.75 + 0.25 * ocrConf),
          };
        }
      }
    }

    // 24-hour e.g. "20:45", "09:15:30" (must use colon so it doesn't confuse monetary decimals!)
    if (!bestTime || bestTime.score < 0.9) {
      const time24Regex = /\b([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?\b/g;
      while ((m = time24Regex.exec(line)) !== null) {
        const hh = parseInt(m[1], 10);
        const mm = parseInt(m[2], 10);
        // Avoid matching pure colon-separated ratios unless time/date cues exist
        if (hh > 23 || mm > 59) continue;
        // Convert cleanly to 12-hour display format? Preserve readable 12h format matching UI example
        const mer = hh >= 12 ? 'PM' : 'AM';
        const hh12 = hh % 12 === 0 ? 12 : hh % 12;
        const formatted = `${String(hh12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${mer}`;
        const score = hasTimeLabel ? 0.94 : hasDateLabel ? 0.85 : 0.72;
        if (!bestTime || score > bestTime.score) {
          bestTime = {
            formatted,
            score,
            source: line,
            conf: score * (0.75 + 0.25 * ocrConf),
          };
        }
      }
    }
  }

  return {
    billDate: bestDate
      ? makeField(bestDate.iso, bestDate.conf, bestDate.source)
      : makeField<string>(null, 0, undefined, 'No bill date detected'),
    billTime: bestTime
      ? makeField(bestTime.formatted, bestTime.conf, bestTime.source)
      : makeField<string>(null, 0, undefined, 'No bill time detected'),
  };
}

// --- Invoice / Receipt Number Extraction ---

export function extractInvoiceNumber(
  rows: ReconstructedRow[],
  gstin: string | null
): ExtractedField<string> {
  const invoicePatterns: Array<{ regex: RegExp; score: number }> = [
    { regex: /\b(?:TAX\s*)?INV(?:OICE)?\s*(?:NO\.?|NUM(?:BER)?|#)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-\/]{1,24})\b/i, score: 0.95 },
    { regex: /\b(?:BILL|RECEIPT|RCPT)\s*(?:NO\.?|NUM(?:BER)?|#)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-\/]{1,24})\b/i, score: 0.92 },
    { regex: /\b(?:ORDER|CHK|CHECK|TOKEN)\s*(?:NO\.?|NUM(?:BER)?|#)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-\/]{1,24})\b/i, score: 0.76 },
    { regex: /\b(?:MEMO|REF)\s*(?:NO\.?|#)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-\/]{1,24})\b/i, score: 0.72 },
  ];

  let best: { value: string; score: number; source: string; conf: number } | null = null;

  for (const row of rows) {
    const line = row.text;
    // Skip lines that are GSTIN/PAN/FSSAI/CIN/Phone labels (unless line also explicitly says Bill No / Inv No)
    if (
      /\b(GSTIN|PAN|FSSAI|CIN|TAN|HSN|SAC|PHONE|PH\.?|TEL|MOB)\b/i.test(line) &&
      !/\b(INV(?:OICE)?|BILL|RECEIPT)\s*(NO\.?|#)/i.test(line)
    ) {
      continue;
    }

    for (const { regex, score } of invoicePatterns) {
      const m = line.match(regex);
      if (!m) continue;
      const candidate = m[1].trim().replace(/[,.;:]+$/, '');
      if (candidate.length < 2) continue;

      // Strictly reject GSTIN, dates, pure words like "DATE", "TIME", "TABLE", "CASH"
      if (gstin && candidate.toUpperCase() === gstin.toUpperCase()) continue;
      if (GSTIN_REGEX.test(candidate)) continue;
      if (/^(DATE|TIME|TABLE|CASH|CARD|UPI|TOTAL|GST|AMT|PAGE|COPY|NO)$/i.test(candidate)) continue;
      if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(candidate)) continue;
      // Must contain at least one digit
      if (!/\d/.test(candidate)) continue;
      // Reject 10-digit Indian mobile numbers
      if (/^[6-9]\d{9}$/.test(candidate)) continue;

      const conf = score * (0.75 + 0.25 * (row.confidence ?? 0.8));
      if (!best || score > best.score) {
        best = { value: candidate, score, source: line, conf };
      }
    }
  }

  return best
    ? makeField(best.value, best.conf, best.source)
    : makeField<string>(null, 0, undefined, 'No invoice number detected');
}

// --- Individual Line Items Extraction ---

const LINE_ITEM_SKIP_REGEX =
  /\b(SUB[\s\-]?TOTAL|GRAND\s*TOTAL|NET\s*TOTAL|NET\s*AMOUNT|NET\s*PAYABLE|AMOUNT\s*PAYABLE|TOTAL\s*PAYABLE|TOTAL\s*DUE|TOTAL\s*QTY|TOTAL\s*ITEMS?|TOTAL\s*TAX|TOTAL\s*GST|TOTAL\s*SAVINGS?|TOTAL\b|CGST|SGST|UTGST|IGST|GST\b|VAT\b|TAX\b|SERVICE\s*CH(?:AR)?G|SVC\s*CH|DISCOUNT|DISC\.?|ROUND\s*OFF|ROUNDOFF|R\.?\/?OFF|CASH\b|CARD\b|UPI\b|GPAY|PHONEPE|PAYTM|TENDERED|CHANGE\b|BALANCE\b|THANK\s*YOU|VISIT\s*AGAIN|GSTIN|FSSAI|PHONE|TEL|MOB|ADDRESS|INVOICE\s*NO|BILL\s*NO|RECEIPT\s*NO|DATE\b|TIME\b|TABLE\b|KOT\b|SERVER\b|CASHIER|PARTICULARS|DESCRIPTION|ITEM\s*NAME|QTY\s+RATE|UNIT\s*PRICE|SR\.?\s*NO|SL\.?\s*NO|HSN\b|SAC\b|WELCOME)\b/i;

export function extractLineItems(
  rows: ReconstructedRow[],
  subtotalPaise: number | null,
  totalPaise: number | null
): ReceiptLineItem[] {
  const items: ReceiptLineItem[] = [];
  const ceilingPaise = subtotalPaise && subtotalPaise > 0 ? subtotalPaise : totalPaise;

  // Detect item table start (if header row present) and end (before subtotal/total/tax)
  let startIdx = 0;
  let endIdx = rows.length;

  for (let i = 0; i < rows.length; i++) {
    const line = rows[i].text;
    if (
      startIdx === 0 &&
      /\b(ITEM|PARTICULARS|DESCRIPTION|DESC)\b/i.test(line) &&
      /\b(QTY|QUANTITY|RATE|PRICE|AMT|AMOUNT|TOTAL)\b/i.test(line)
    ) {
      startIdx = i + 1;
      continue;
    }
    if (
      i >= startIdx + 1 &&
      /\b(SUB[\s\-]?TOTAL|GRAND\s*TOTAL|NET\s*PAYABLE|NET\s*AMOUNT|NET\s*TOTAL|TOTAL\s*QTY|TOTAL\s*ITEMS?|CGST|SGST|IGST|THANK\s*YOU)\b/i.test(
        line
      )
    ) {
      endIdx = i;
      break;
    }
  }

  for (let i = startIdx; i < endIdx; i++) {
    const row = rows[i];
    const line = row.text.trim();
    if (!line || line.length < 4) continue;
    if (LINE_ITEM_SKIP_REGEX.test(line)) continue;
    if (GSTIN_REGEX.test(line) || PHONE_LABEL_REGEX.test(line) || ADDRESS_KEYWORDS.test(line)) continue;
    if (/^[*\-=_.:#]+$/.test(line)) continue;

    // Pattern A: "2 x Butter Chicken 640.00" or "2x Cappuccino 360"
    let m = line.match(
      /^(\d+(?:\.\d{1,2})?)\s*[xX×]\s+([A-Za-z][A-Za-z0-9\s&()'\-\/.,]{1,42}?)\s+(?:₹|Rs\.?|INR)?\s*(\d[\d,]*(?:\.\d{1,2})?)(?:\/-)?$/
    );
    if (m) {
      const qty = parseFloat(m[1]);
      const name = m[2].trim().replace(/[-–—]+$/, '').trim();
      const total = parseMoneyTokenToPaise(m[3]);
      if (qty > 0 && qty <= 999 && total && total > 0 && (!ceilingPaise || total <= ceilingPaise)) {
        const unitPrice = Math.round(total / qty);
        items.push({
          id: `item-${items.length + 1}`,
          name,
          quantity: qty,
          unitPricePaise: unitPrice,
          totalPricePaise: total,
          confidence: Number((0.86 * (0.75 + 0.25 * (row.confidence ?? 0.8))).toFixed(2)),
          confidenceLevel: scoreToConfidenceLevel(0.86 * (0.75 + 0.25 * (row.confidence ?? 0.8)), true),
          sourceText: line,
        });
        continue;
      }
    }

    // Pattern B: "Paneer Tikka   2   320.00   640.00" (Name + Qty + Rate + Amount)
    // Also tolerates common thermal OCR decimal typos in last digit like "400.0e" -> "400.00" when Qty*Rate verifies!
    m = line.match(
      /^([A-Za-z][A-Za-z0-9\s&()'\-\/.,]{1,40}?)\s{1,}(\d{1,3}(?:\.\d{1,2})?)\s+(?:₹|Rs\.?)?\s*(\d[\d,]*(?:\.\d[0-9oOeE]?)?)\s+(?:₹|Rs\.?)?\s*(\d[\d,]*(?:\.\d[0-9oOeE]?)?)(?:\/-)?$/
    );
    if (m) {
      const name = m[1].trim().replace(/^\d+[\.\)]\s*/, '');
      const qty = parseFloat(m[2]);
      const fixDecTypo = (s: string) => s.replace(/(\.\d)[oOeE]$/, '$10').replace(/(\.)[oOeE]$/, '$100');
      const rate = parseMoneyTokenToPaise(fixDecTypo(m[3]));
      const total = parseMoneyTokenToPaise(fixDecTypo(m[4]));
      if (
        name.length >= 2 &&
        qty > 0 &&
        qty <= 999 &&
        rate !== null &&
        total !== null &&
        total > 0 &&
        (!ceilingPaise || total <= ceilingPaise)
      ) {
        const mathMatches = Math.abs(Math.round(qty * rate) - total) <= 50;
        const conf = (mathMatches ? 0.94 : 0.65) * (0.75 + 0.25 * (row.confidence ?? 0.8));
        items.push({
          id: `item-${items.length + 1}`,
          name,
          quantity: qty,
          unitPricePaise: rate,
          totalPricePaise: total,
          confidence: Number(conf.toFixed(2)),
          confidenceLevel: scoreToConfidenceLevel(conf, true),
          sourceText: line,
        });
        continue;
      }
    }

    // Pattern C: "Butter Naan   2 x 60   120.00"
    m = line.match(
      /^([A-Za-z][A-Za-z0-9\s&()'\-\/.,]{1,40}?)\s+(\d+(?:\.\d{1,2})?)\s*[xX×@]\s*(?:₹|Rs\.?)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s+(?:₹|Rs\.?)?\s*(\d[\d,]*(?:\.\d{1,2})?)(?:\/-)?$/
    );
    if (m) {
      const name = m[1].trim();
      const qty = parseFloat(m[2]);
      const rate = parseMoneyTokenToPaise(m[3]);
      const total = parseMoneyTokenToPaise(m[4]);
      if (qty > 0 && rate !== null && total !== null && total > 0 && (!ceilingPaise || total <= ceilingPaise)) {
        const conf = 0.92 * (0.75 + 0.25 * (row.confidence ?? 0.8));
        items.push({
          id: `item-${items.length + 1}`,
          name,
          quantity: qty,
          unitPricePaise: rate,
          totalPricePaise: total,
          confidence: Number(conf.toFixed(2)),
          confidenceLevel: scoreToConfidenceLevel(conf, true),
          sourceText: line,
        });
        continue;
      }
    }

    // Pattern D: "Cold Coffee   180.00" (Name + Amount; only if decimal or currency symbol or inside detected item table)
    if (startIdx > 0 || /\.\d{2}\b|₹|Rs\.?/i.test(line)) {
      m = line.match(
        /^(?:\d{1,2}[\.\)]\s*)?([A-Za-z][A-Za-z0-9\s&()'\-\/.,]{2,42}?)\s+(?:₹|Rs\.?|INR)?\s*(\d[\d,]*\.\d{2})(?:\/-)?$/
      );
      if (m) {
        const name = m[1].trim();
        const total = parseMoneyTokenToPaise(m[2]);
        // Exclude trailing percentage lines or invoice-like codes
        if (
          name.length >= 2 &&
          !/[%]/.test(name) &&
          !/^(pin|ph|tel|gst|ref|inv|bill|ord|date|time|kot|rate|qty)/i.test(name) &&
          total &&
          total > 0 &&
          (!ceilingPaise || total <= ceilingPaise)
        ) {
          const conf = (startIdx > 0 ? 0.78 : 0.62) * (0.75 + 0.25 * (row.confidence ?? 0.8));
          items.push({
            id: `item-${items.length + 1}`,
            name,
            quantity: 1,
            unitPricePaise: total,
            totalPricePaise: total,
            confidence: Number(conf.toFixed(2)),
            confidenceLevel: scoreToConfidenceLevel(conf, true),
            sourceText: line,
          });
        }
      }
    }
  }

  // Cap unreasonable noise lists
  return items.slice(0, 60);
}

// --- Expense Category Suggestion ---

export function suggestCategory(
  merchantName: string | null,
  rawText: string,
  lineItems: ReceiptLineItem[]
): { category: string; titleSuggestion: string | null; reason: string } {
  const combined = `${merchantName || ''} ${lineItems.map((i) => i.name).join(' ')} ${rawText.slice(0, 600)}`.toLowerCase();

  const rules: Array<{ category: string; regex: RegExp; titleHint: string; reason: string }> = [
    {
      category: 'FLIGHTS',
      regex: /\b(indigo|air\s*india|vistara|akasa|spicejet|go\s*first|airline|airways|boarding\s*pass|flight|pnr|airport)\b/,
      titleHint: 'Flight Booking',
      reason: 'Matched airline/flight keywords',
    },
    {
      category: 'ACCOMMODATION',
      regex: /\b(hotel|resort|villa|lodge|inn\b|hostel|homestay|airbnb|oyo|taj\b|marriott|hyatt|novotel|radisson|room\s*tariff|check[\s\-]?in|check[\s\-]?out|nights?\s*stay|accommodation)\b/,
      titleHint: 'Hotel Stay',
      reason: 'Matched hotel/accommodation keywords',
    },
    {
      category: 'TRANSPORT',
      regex: /\b(petrol|diesel|fuel|hpcl|bpcl|iocl|indian\s*oil|bharat\s*petroleum|shell\b|cng\b|uber|ola\b|rapido|cab\b|taxi|auto\s*fare|metro\s*rail|irctc|train|railway|bus\s*ticket|redbus|toll\s*plaza|fastag|parking)\b/,
      titleHint: 'Transport / Fuel',
      reason: 'Matched fuel/transport keywords',
    },
    {
      category: 'FOOD_AND_DRINK',
      regex: /\b(restaurant|cafe|coffee|starbucks|blue\s*tokai|third\s*wave|bistro|kitchen|diner|dhaba|biryani|pizza|burger|bakery|bar\b|pub\b|brewery|lounge|shack|sweets|thali|tandoor|paneer|chicken|naan|cappuccino|latte|espresso|tea\b|chai\b|dine[\s\-]?in|takeaway|zomato|swiggy|fssai|table\s*no|kot\b)\b/,
      titleHint: 'Meal / Restaurant Bill',
      reason: 'Matched restaurant/cafe/food keywords',
    },
    {
      category: 'GROCERIES',
      regex: /\b(dmart|d[\s\-]mart|reliance\s*smart|reliance\s*fresh|bigbasket|blinkit|zepto|instamart|supermarket|hypermarket|grocery|groceries|kirana|vegetables|fruits|dairy|milk\b|nature'?s\s*basket)\b/,
      titleHint: 'Groceries',
      reason: 'Matched supermarket/grocery keywords',
    },
    {
      category: 'ENTERTAINMENT',
      regex: /\b(pvr\b|inox\b|cinepolis|cinema|movie|multiplex|bookmyshow|concert|event|ticket|amusement|museum|spa\b|scuba|boating|adventure|club\s*entry)\b/,
      titleHint: 'Entertainment / Tickets',
      reason: 'Matched entertainment/ticket keywords',
    },
    {
      category: 'SHOPPING',
      regex: /\b(mall\b|zara|h&m|uniqlo|westside|pantaloons|shoppers\s*stop|lifestyle|decathlon|croma|reliance\s*digital|apple\s*store|apparel|garments|footwear|clothing|boutique|emporium|souvenir)\b/,
      titleHint: 'Shopping',
      reason: 'Matched retail/shopping keywords',
    },
    {
      category: 'UTILITIES',
      regex: /\b(electricity|power\s*bill|bescom|tata\s*power|adani\s*electricity|water\s*bill|gas\s*bill|broadband|wifi|jio\s*fiber|airtel|recharge|telecom)\b/,
      titleHint: 'Utility Bill',
      reason: 'Matched utility/bill keywords',
    },
  ];

  // Prioritize merchant name match first
  if (merchantName) {
    const mLower = merchantName.toLowerCase();
    for (const rule of rules) {
      if (rule.regex.test(mLower)) {
        return {
          category: rule.category,
          titleSuggestion: `${merchantName}`,
          reason: `${rule.reason} in merchant name`,
        };
      }
    }
  }

  for (const rule of rules) {
    if (rule.regex.test(combined)) {
      return {
        category: rule.category,
        titleSuggestion: merchantName ? merchantName : rule.titleHint,
        reason: rule.reason,
      };
    }
  }

  return {
    category: 'OTHER',
    titleSuggestion: merchantName || null,
    reason: 'Default category (no specific keywords matched)',
  };
}
