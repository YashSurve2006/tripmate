import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

const RECEIPTS_DIR = `${FileSystem.documentDirectory || ''}receipts/`;
const MAX_RECEIPT_FILE_BYTES = 20 * 1024 * 1024; // 20 MB

export interface SavedReceiptAttachment {
  storagePath: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
}

function sanitizeFileSegment(raw: string): string {
  return (
    raw
      .trim()
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/_+/g, '_')
      .slice(0, 80) || 'receipt'
  );
}

function inferExtension(fileName: string, mimeType: string): string {
  const lowerName = fileName.toLowerCase();
  if (lowerName.endsWith('.pdf') || mimeType === 'application/pdf') return '.pdf';
  if (lowerName.endsWith('.png') || mimeType === 'image/png') return '.png';
  if (lowerName.endsWith('.webp') || mimeType === 'image/webp') return '.webp';
  return '.jpg';
}

export class BillAttachmentService {
  /**
   * Ensures the app-managed persistent receipts directory exists.
   * Paths inside `documentDirectory/receipts/` survive app restarts and OS cache purges.
   */
  static async ensureDirectory(): Promise<void> {
    if (Platform.OS === 'web' || !FileSystem.documentDirectory) return;
    const info = await FileSystem.getInfoAsync(RECEIPTS_DIR);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(RECEIPTS_DIR, { intermediates: true });
    }
  }

  /**
   * Copies the ORIGINAL receipt image or PDF into TripMate's permanent document directory.
   * Preserves the untouched original image separately from temporary OCR-enhanced cache images.
   */
  static async persistOriginalAttachment(
    sourceUri: string,
    originalFileName: string,
    mimeType: string
  ): Promise<SavedReceiptAttachment> {
    if (!sourceUri) {
      throw new Error('Missing receipt file URI.');
    }

    if (Platform.OS === 'web' || !FileSystem.documentDirectory) {
      return {
        storagePath: sourceUri,
        fileName: sanitizeFileSegment(originalFileName || `receipt_${Date.now()}.jpg`),
        mimeType: mimeType || 'image/jpeg',
        fileSizeBytes: 0,
      };
    }

    await BillAttachmentService.ensureDirectory();

    const ext = inferExtension(originalFileName, mimeType);
    const baseName = sanitizeFileSegment(originalFileName.replace(/\.[^/.]+$/, ''));
    const uniqueName = `bill_${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${baseName}${ext}`;
    const destUri = `${RECEIPTS_DIR}${uniqueName}`;

    // Verify source exists before copying
    const sourceInfo = await FileSystem.getInfoAsync(sourceUri);
    if (!sourceInfo.exists) {
      throw new Error('Original receipt file is no longer accessible. Please recapture or re-select it.');
    }

    const sourceSize =
      'size' in sourceInfo && typeof sourceInfo.size === 'number' ? sourceInfo.size : 0;
    if (sourceSize > MAX_RECEIPT_FILE_BYTES) {
      throw new Error('Receipt file exceeds the 20 MB maximum size limit.');
    }

    await FileSystem.copyAsync({
      from: sourceUri,
      to: destUri,
    });

    const savedInfo = await FileSystem.getInfoAsync(destUri);
    if (!savedInfo.exists) {
      throw new Error('Failed to verify persisted receipt image in app storage.');
    }

    const savedSize =
      'size' in savedInfo && typeof savedInfo.size === 'number' ? savedInfo.size : sourceSize;

    return {
      storagePath: destUri,
      fileName: originalFileName || uniqueName,
      mimeType:
        mimeType ||
        (ext === '.pdf'
          ? 'application/pdf'
          : ext === '.png'
          ? 'image/png'
          : ext === '.webp'
          ? 'image/webp'
          : 'image/jpeg'),
      fileSizeBytes: savedSize,
    };
  }

  /**
   * Removes an orphaned persisted receipt file (e.g., if SQLite transaction fails).
   */
  static async removeFileSafely(uri: string | null | undefined): Promise<void> {
    if (!uri || Platform.OS === 'web') return;
    // Never delete files outside our app-managed directory or remote URLs
    if (!uri.startsWith(RECEIPTS_DIR) && !uri.includes('/cache/')) return;
    try {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    } catch {
      // Non-fatal cleanup
    }
  }

  /**
   * Checks whether a persisted receipt file still exists on device storage.
   */
  static async exists(uri: string | null | undefined): Promise<boolean> {
    if (!uri) return false;
    if (Platform.OS === 'web' || uri.startsWith('http')) return true;
    try {
      const info = await FileSystem.getInfoAsync(uri);
      return info.exists;
    } catch {
      return false;
    }
  }

  /**
   * Returns a safe MIME type for supported receipt formats.
   */
  static isSupportedReceiptFormat(fileName: string, mimeType?: string | null): boolean {
    const lowerName = (fileName || '').toLowerCase();
    const lowerMime = (mimeType || '').toLowerCase();
    return (
      lowerMime === 'image/jpeg' ||
      lowerMime === 'image/jpg' ||
      lowerMime === 'image/png' ||
      lowerMime === 'image/webp' ||
      lowerMime === 'application/pdf' ||
      /\.(jpe?g|png|webp|pdf)$/i.test(lowerName)
    );
  }
}
