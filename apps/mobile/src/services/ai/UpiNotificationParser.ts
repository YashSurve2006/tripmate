import { ParsedUpiNotification, RawCapturedNotification } from './types';

const PACKAGE_TO_APP_NAME: Record<string, string> = {
  'com.google.android.apps.nbu.paisa.user': 'Google Pay',
  'com.phonepe.app': 'PhonePe',
  'net.one97.paytm': 'Paytm',
  'in.org.npci.upiapp': 'BHIM',
  'com.infrasoft.dnsbank': 'BHIM DNS Pay',
  'com.dnsbank.mobile': 'DNS Bank',
  'com.snapwork.hdfc': 'HDFC Bank',
  'com.csam.icici.bank.imobile': 'ICICI iMobile',
  'com.sbi.lotusintouch': 'SBI YONO',
  'com.axis.mobile': 'Axis Bank',
  'com.msf.kbank.mobile': 'Kotak Bank',
};

const IGNORE_PATTERNS = [
  /\b(OTP|one\s*time\s*password|verification\s*code|PIN\s*reset)\b/i,
  /\b(credited|received|refund|cashback|reward|won\s*₹|offer|discount\s*up\s*to|apply\s*now|loan\s*approved|pre[\s\-]?approved|limit\s*increased|bill\s*is\s*due|reminder|due\s*date)\b/i,
  /\b(available\s*balance\s*is|avl\.?\s*bal\.?\s*is)\b(?!.*\b(debited|paid|sent|spent)\b)/i,
  /\b(failed|declined|unsuccessful|cancelled)\b/i,
];

const DEBIT_INDICATORS = /\b(debited|paid|sent|spent|charged|withdrawn|transferred\s+to|payment\s+of|you\s+paid|upi\s*debit)\b/i;

function parseIndianAmountToPaise(raw: string): number | null {
  const clean = raw.replace(/,/g, '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const parts = clean.split('.');
  const whole = parseInt(parts[0], 10);
  const frac = parts[1] ? parseInt(parts[1].padEnd(2, '0'), 10) : 0;
  const paise = whole * 100 + frac;
  return paise > 0 && Number.isSafeInteger(paise) ? paise : null;
}

function cleanMerchantName(raw: string): string | null {
  const cleaned = raw
    .replace(/\b(via|using|through|on|ref|utr|upi|avl|bal|balance|info|from|a\/c|acct|account)\b.*$/i, '')
    .replace(/\.+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 2 || cleaned.length > 50) return null;
  // Reject bare numbers/account masks
  if (/^[\dX*.\s-]+$/i.test(cleaned)) return null;
  return cleaned;
}

/**
 * Parses an incoming Indian bank or UPI debit notification 100% locally.
 * Returns null for credits, OTPs, promotional messages, failed payments, or non-debit alerts.
 */
export function parseUpiDebitNotification(
  notif: RawCapturedNotification
): ParsedUpiNotification | null {
  const combined = `${notif.title || ''} ${notif.text || ''}`.replace(/\s+/g, ' ').trim();
  if (!combined || combined.length < 8) return null;

  // Reject OTPs, credits, promos, balance alerts, failed txns
  if (IGNORE_PATTERNS.some((re) => re.test(combined))) return null;

  // Require an explicit debit cue
  if (!DEBIT_INDICATORS.test(combined)) return null;

  // Extract amount (prefer currency-prefixed match)
  const amountRegex = /(?:₹|Rs\.?|INR)\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/i;
  const amtMatch = combined.match(amountRegex);
  if (!amtMatch) return null;

  const amountPaise = parseIndianAmountToPaise(amtMatch[1]);
  if (!amountPaise || amountPaise <= 0) return null;

  // Extract merchant / payee name
  let merchant: string | null = null;
  const merchantPatterns = [
    /\bpaid\s+(?:₹|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?\s+to\s+([A-Za-z0-9][A-Za-z0-9\s&'.,\-]{1,42})/i,
    /\bsent\s+(?:₹|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?\s+to\s+([A-Za-z0-9][A-Za-z0-9\s&'.,\-]{1,42})/i,
    /\b(?:at|to)\s+([A-Za-z][A-Za-z0-9\s&'.,\-]{1,42})(?:\s+(?:on|via|ref|utr|upi|from|\.)|$)/i,
    /\bto\s+VPA\s+([A-Za-z0-9._-]+@[A-Za-z0-9._-]+)/i,
  ];
  for (const re of merchantPatterns) {
    const m = combined.match(re);
    if (m) {
      merchant = cleanMerchantName(m[1]);
      if (merchant) break;
    }
  }

  // Extract UPI Ref / UTR number (for deduplication!)
  const refMatch = combined.match(/\b(?:UPI\s*Ref(?:\s*No\.?)?|UTR(?:\s*No\.?)?|Ref(?:\s*No\.?)?)\s*[:\-]?\s*([A-Z0-9]{8,20})\b/i);
  const referenceId = refMatch ? refMatch[1].toUpperCase() : null;

  const paymentApp = PACKAGE_TO_APP_NAME[notif.packageName] || notif.title?.trim() || 'UPI / Bank';

  return {
    amountPaise,
    merchant,
    paymentApp,
    referenceId,
    rawTitle: notif.title || '',
    rawText: notif.text || '',
    packageName: notif.packageName || '',
    detectedAtIso: new Date(notif.postedAt || Date.now()).toISOString(),
  };
}
