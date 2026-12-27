import AsyncStorage from '@react-native-async-storage/async-storage';
import { BillScanSession, ScanSource } from './types';

const PENDING_SCAN_STORAGE_KEY = '@tripmate:pending_bill_scan_v1';

export interface PendingCaptureInput {
  uri: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  source: ScanSource;
  rotateDegrees?: number;
}

// In-memory fast handoff between scanner/camera/processing/review screens
let activeScanSession: BillScanSession | null = null;
let pendingCapture: PendingCaptureInput | null = null;

export function setPendingCaptureInput(input: PendingCaptureInput | null): void {
  pendingCapture = input;
}

export function consumePendingCaptureInput(): PendingCaptureInput | null {
  const val = pendingCapture;
  pendingCapture = null;
  return val;
}

/**
 * Stores the current scan session in memory AND persists it to AsyncStorage
 * so if Android terminates/restarts TripMate during review, the user can recover it.
 */
export async function saveScanSession(session: BillScanSession): Promise<void> {
  activeScanSession = session;
  try {
    await AsyncStorage.setItem(PENDING_SCAN_STORAGE_KEY, JSON.stringify(session));
  } catch (err) {
    console.warn('[scanSession] Failed to persist pending scan session:', err);
  }
}

export function getActiveScanSession(): BillScanSession | null {
  return activeScanSession;
}

export async function loadPendingScanSession(): Promise<BillScanSession | null> {
  if (activeScanSession) return activeScanSession;
  try {
    const raw = await AsyncStorage.getItem(PENDING_SCAN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BillScanSession;
    if (!parsed?.id || !parsed?.asset?.originalUri || !parsed?.parsedReceipt) {
      return null;
    }
    activeScanSession = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export async function clearScanSession(): Promise<void> {
  activeScanSession = null;
  try {
    await AsyncStorage.removeItem(PENDING_SCAN_STORAGE_KEY);
  } catch {
    // ignore
  }
}
