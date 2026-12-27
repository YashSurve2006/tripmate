import { Alert, Clipboard, Linking, Platform } from 'react-native';

export type UpiAppId = 'GENERIC' | 'GPAY' | 'PHONEPE' | 'PAYTM' | 'BHIM';

export interface UpiPaymentParams {
  payeeUpiId: string;
  payeeName: string;
  amountPaise: number;
  currency?: string;
  note?: string;
}

export const UPI_APPS: ReadonlyArray<{
  id: UpiAppId;
  label: string;
  shortLabel: string;
  color: string;
  scheme: string;
}> = [
  { id: 'GPAY', label: 'Google Pay', shortLabel: 'GPay', color: '#4285F4', scheme: 'tez://upi/pay' },
  { id: 'PHONEPE', label: 'PhonePe', shortLabel: 'PhonePe', color: '#5F259F', scheme: 'phonepe://pay' },
  { id: 'PAYTM', label: 'Paytm', shortLabel: 'Paytm', color: '#00BAF2', scheme: 'paytmmp://pay' },
  // Use standard NPCI `upi://pay` scheme for BHIM & BHIM DNS Pay (newer versions reject `bhim://upi/pay`)
  { id: 'BHIM', label: 'BHIM / DNS Pay', shortLabel: 'BHIM', color: '#00897B', scheme: 'upi://pay' },
  { id: 'GENERIC', label: 'Any UPI App', shortLabel: 'Any UPI', color: '#10B981', scheme: 'upi://pay' },
];

/**
 * Basic structural validation for Indian UPI VPAs, including cooperative banks
 * such as DNS Bank (`@okdnsbank`), `@okaxis`, `@okhdfcbank`, `@ybl`, `@upi`, etc.
 */
export function isValidUpiId(upiId: string): boolean {
  const clean = upiId.trim();
  if (!clean) return false;
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9._-]{2,64}$/.test(clean);
}

/**
 * Sanitizes text fields (`pn`, `tn`) to safe alphanumeric characters and single spaces
 * so strict NPCI / BHIM / BHIM DNS Pay URI parsers don't reject punctuation or emojis.
 */
function sanitizeUpiText(value: string, fallback: string, maxLen: number): string {
  const cleaned = value
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

/**
 * Builds an NPCI-compliant UPI payment URI with:
 * - Literal `@` in `pa=` (never `%40`, which strict parsers like BHIM reject or double-encode)
 * - Exact 2-decimal INR amount (`am=`)
 * - Plain alphanumeric `pn=` and `tn=` with no merchant-only tags (`mc`, `tr`) for P2P safety
 */
export function buildUpiPaymentUrl(
  params: UpiPaymentParams,
  appId: UpiAppId = 'GENERIC'
): string {
  const app = UPI_APPS.find((a) => a.id === appId) || UPI_APPS[UPI_APPS.length - 1];
  const cleanVpa = params.payeeUpiId.trim().replace(/\s+/g, '');
  const payeeName = sanitizeUpiText(params.payeeName || '', 'Recipient', 40);
  const amount = (Math.max(0, params.amountPaise) / 100).toFixed(2);
  const currency = (params.currency || 'INR').toUpperCase();
  const note = sanitizeUpiText(params.note || '', 'TripMate settlement', 50);

  // Keep literal '@' in pa= — do NOT wrap cleanVpa in encodeURIComponent()
  const query = [
    `pa=${cleanVpa}`,
    `pn=${encodeURIComponent(payeeName)}`,
    `am=${amount}`,
    `cu=${currency}`,
    `tn=${encodeURIComponent(note)}`,
  ].join('&');

  return `${app.scheme}?${query}`;
}

/**
 * Formats a clean clipboard payload for manual paste inside BHIM / BHIM DNS Pay / any bank app
 * when unsigned P2P deep-link intents are restricted by NPCI security policies.
 */
export function formatUpiCopyDetails(params: UpiPaymentParams): string {
  const vpa = params.payeeUpiId.trim();
  const amount = (Math.max(0, params.amountPaise) / 100).toFixed(2);
  const note = sanitizeUpiText(params.note || '', 'TripMate settlement', 50);
  return `${vpa}\nAmount: ₹${amount}\nNote: ${note}`;
}

/**
 * Launches a specific UPI app on Android/iOS with automatic fallback to generic `upi://pay`.
 * On web, copies/shows the payment URI cleanly since desktop browsers don't handle UPI intents.
 */
export async function launchUpiPayment(
  params: UpiPaymentParams,
  appId: UpiAppId = 'GENERIC'
): Promise<{ launched: boolean; url: string }> {
  if (!isValidUpiId(params.payeeUpiId)) {
    Alert.alert(
      'Invalid UPI ID',
      'Please enter a valid UPI ID (for example: rahul@okaxis or 9876543210@ybl).'
    );
    return { launched: false, url: '' };
  }

  if (params.amountPaise <= 0) {
    Alert.alert('Invalid Amount', 'Payment amount must be greater than ₹0.');
    return { launched: false, url: '' };
  }

  const targetUrl = buildUpiPaymentUrl(params, appId);
  const fallbackUrl = buildUpiPaymentUrl(params, 'GENERIC');

  if (Platform.OS === 'web') {
    Alert.alert(
      'UPI Payment Link Ready',
      `On your Android phone, this redirects straight into ${
        UPI_APPS.find((a) => a.id === appId)?.label || 'your UPI app'
      } with ₹${(params.amountPaise / 100).toFixed(2)} pre-filled for ${params.payeeUpiId.trim()}.`
    );
    return { launched: false, url: targetUrl };
  }

  try {
    // On Android 11+ (including Android 16), Linking.canOpenURL can return false if a scheme
    // isn't in <queries> yet — so try openURL directly inside try/catch before falling back.
    try {
      await Linking.openURL(targetUrl);
      return { launched: true, url: targetUrl };
    } catch {
      // Try generic upi://pay chooser if specific app scheme wasn't installed
    }

    if (appId !== 'GENERIC') {
      try {
        await Linking.openURL(fallbackUrl);
        return { launched: true, url: fallbackUrl };
      } catch {
        // Fall through to alert below
      }
    }

    Alert.alert(
      'UPI App Not Found',
      `No compatible UPI app could open this link. Copy the details and paste inside BHIM DNS Pay, GPay, PhonePe, or Paytm:\n\n${params.payeeUpiId.trim()}\nAmount: ₹${(params.amountPaise / 100).toFixed(2)}`,
      [
        {
          text: 'Copy UPI ID',
          onPress: () => Clipboard.setString(params.payeeUpiId.trim()),
        },
        { text: 'OK' },
      ]
    );
    return { launched: false, url: targetUrl };
  } catch {
    Alert.alert(
      'Unable to Open UPI App',
      `Please pay manually in BHIM DNS Pay, GPay, PhonePe, or Paytm:\n\n${params.payeeUpiId.trim()}\nAmount: ₹${(params.amountPaise / 100).toFixed(2)}`,
      [
        {
          text: 'Copy UPI ID',
          onPress: () => Clipboard.setString(params.payeeUpiId.trim()),
        },
        { text: 'OK' },
      ]
    );
    return { launched: false, url: targetUrl };
  }
}
