import { NativeModules, Platform } from 'react-native';
import { api } from '../api';
import { parseUpiDebitNotification } from './UpiNotificationParser';
import { CapturedTransactionRow, RawCapturedNotification } from './types';

interface TripMateNotificationNative {
  isPermissionGranted: () => Promise<boolean>;
  openNotificationListenerSettings: () => Promise<boolean>;
  drainCapturedNotifications: () => Promise<RawCapturedNotification[]>;
  isEnabledPref: () => Promise<boolean>;
  setEnabledPref: (enabled: boolean) => Promise<boolean>;
}

const nativeNotif: TripMateNotificationNative | undefined =
  NativeModules?.TripMateNotification;

export class NotificationCaptureService {
  static isSupported(): boolean {
    return Platform.OS === 'android' && Boolean(nativeNotif?.isPermissionGranted);
  }

  static async isPermissionGranted(): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      return await nativeNotif!.isPermissionGranted();
    } catch {
      return false;
    }
  }

  static async isOptedIn(): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      return await nativeNotif!.isEnabledPref();
    } catch {
      return false;
    }
  }

  static async setOptedIn(enabled: boolean): Promise<void> {
    if (!this.isSupported()) return;
    await nativeNotif!.setEnabledPref(enabled);
  }

  static async openSettings(): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      return await nativeNotif!.openNotificationListenerSettings();
    } catch {
      return false;
    }
  }

  /**
   * Drains locally buffered bank/UPI debit notifications from the native Android
   * NotificationListenerService, parses them strictly on-device, deduplicates by
   * reference/timestamp/amount, and saves valid debit alerts into SQLite.
   */
  static async syncCapturedDebits(): Promise<CapturedTransactionRow[]> {
    if (!this.isSupported()) {
      return api.getCapturedTransactions('PENDING');
    }

    try {
      const enabled = await this.isOptedIn();
      if (!enabled) {
        return api.getCapturedTransactions('PENDING');
      }

      const rawList = await nativeNotif!.drainCapturedNotifications();
      for (const raw of rawList || []) {
        const parsed = parseUpiDebitNotification(raw);
        if (!parsed) continue;
        await api.saveCapturedTransaction(parsed);
      }
    } catch (err) {
      console.warn('[NotificationCaptureService] Sync skipped:', err);
    }

    return api.getCapturedTransactions('PENDING');
  }
}
