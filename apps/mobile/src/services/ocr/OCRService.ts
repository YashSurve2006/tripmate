import { NativeModules, Platform } from 'react-native';
import { BillImageProcessor } from './BillImageProcessor';
import { parseReceiptFromOcr } from './ReceiptParser';
import {
  BillScanSession,
  OcrAvailability,
  OcrRawResult,
  ParsedReceipt,
  PendingScanAsset,
  ProcessingStage,
  ScanSource,
} from './types';

interface TripMateOcrNativeModule {
  isAvailable: () => Promise<OcrAvailability>;
  launchDocumentScanner: () => Promise<{
    uri: string;
    fileName: string;
    fileSizeBytes: number;
    pageCount: number;
  }>;
  recognizeText: (imageUri: string) => Promise<OcrRawResult>;
  extractPdfText: (pdfUri: string) => Promise<OcrRawResult>;
}

const nativeOcr: TripMateOcrNativeModule | undefined = NativeModules?.TripMateOcr;

export class OcrError extends Error {
  code: string;
  recoverable: boolean;

  constructor(code: string, message: string, recoverable = true) {
    super(message);
    this.name = 'OcrError';
    this.code = code;
    this.recoverable = recoverable;
  }
}

export class OCRService {
  /**
   * Checks whether genuine on-device Google ML Kit OCR is compiled into this build.
   * Note: Expo Go does not include custom native modules; requires a TripMate dev/release build.
   */
  static async checkAvailability(): Promise<OcrAvailability> {
    if (Platform.OS !== 'android' || !nativeOcr?.isAvailable) {
      return {
        available: false,
        mlKitText: false,
        documentScanner: false,
        pdfRenderer: false,
        platform: Platform.OS,
      };
    }

    try {
      return await nativeOcr.isAvailable();
    } catch {
      return {
        available: false,
        mlKitText: false,
        documentScanner: false,
        pdfRenderer: false,
        platform: Platform.OS,
      };
    }
  }

  /**
   * Launches Google Play Services ML Kit Document Scanner with automatic receipt edge detection,
   * perspective correction, cropping, and shadow cleaning.
   * Throws OcrError('SCANNER_CANCELLED') when user dismisses cleanly.
   */
  static async launchSmartDocumentScanner(): Promise<{
    uri: string;
    fileName: string;
    fileSizeBytes: number;
  }> {
    if (Platform.OS !== 'android' || !nativeOcr?.launchDocumentScanner) {
      throw new OcrError(
        'SCANNER_UNAVAILABLE',
        'Smart Document Scanner requires an Android development or release build with Google ML Kit. Use Live Camera or Gallery instead.',
        true
      );
    }

    try {
      const result = await nativeOcr.launchDocumentScanner();
      return {
        uri: result.uri,
        fileName: result.fileName || `scan_${Date.now()}.jpg`,
        fileSizeBytes: result.fileSizeBytes || 0,
      };
    } catch (err: any) {
      const code = err?.code || 'SCANNER_FAILED';
      const msg = err?.message || 'Document scanner failed to capture the receipt.';
      throw new OcrError(code, msg, code !== 'SCANNER_UNAVAILABLE');
    }
  }

  /**
   * Executes the full genuine offline OCR pipeline on an actual image or PDF file.
   * Emits real lifecycle stage transitions — never simulates fake progress or returns mock data.
   */
  static async scanBill(
    input: {
      uri: string;
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
      source: ScanSource;
      rotateDegrees?: number;
    },
    onStage?: (stage: ProcessingStage) => void
  ): Promise<BillScanSession> {
    if (!input.uri) {
      throw new OcrError('INVALID_URI', 'No bill image or PDF was provided to scan.');
    }

    if (Platform.OS !== 'android' || !nativeOcr?.recognizeText) {
      throw new OcrError(
        'NATIVE_MODULE_MISSING',
        'On-device Google ML Kit OCR is not available in this runtime. Build and run the Android app (npx expo run:android or npm run build:apk:debug) to enable real OCR scanning.',
        false
      );
    }

    const isPdf =
      input.mimeType === 'application/pdf' || input.fileName.toLowerCase().endsWith('.pdf');

    let qualityReport = null;
    let processedUri: string | null = null;
    let rawOcr: OcrRawResult;

    try {
      if (isPdf) {
        onStage?.('PREPARING_IMAGE');
        onStage?.('DETECTING_TEXT');
        rawOcr = await nativeOcr.extractPdfText(input.uri);
      } else {
        // Stage 1: Real image quality inspection + enhancement for OCR (original stays untouched!)
        onStage?.('PREPARING_IMAGE');
        qualityReport = await BillImageProcessor.analyzeQuality(input.uri);
        const enhanced = await BillImageProcessor.prepareForOcr(input.uri, qualityReport, {
          rotateDegrees: input.rotateDegrees,
        });
        processedUri = enhanced.uri;

        // Stage 2: Real Google ML Kit on-device text recognition
        onStage?.('DETECTING_TEXT');
        rawOcr = await nativeOcr.recognizeText(enhanced.uri);

        // Retry with original untouched image if enhanced image yielded almost no text
        // (e.g., thermal receipt with colored background where aggressive contrast washed out text)
        if ((!rawOcr.rawText || rawOcr.rawText.trim().length < 15) && enhanced.uri !== input.uri) {
          const fallbackRaw = await nativeOcr.recognizeText(input.uri);
          if ((fallbackRaw.rawText || '').trim().length > (rawOcr.rawText || '').trim().length) {
            rawOcr = fallbackRaw;
          }
        }
      }
    } catch (err: any) {
      throw new OcrError(
        err?.code || 'OCR_FAILED',
        err?.message || 'Unable to read text from this receipt. Try retaking in better lighting.',
        true
      );
    }

    // Check if genuinely empty text returned
    if (!rawOcr.rawText || rawOcr.rawText.trim().length === 0) {
      throw new OcrError(
        'NO_TEXT_DETECTED',
        'No readable text was found on this receipt. Make sure the bill is well-lit, in focus, flat, and upright, then try again.',
        true
      );
    }

    // Stages 3..7: Real contextual receipt parsing (emits genuine stage callbacks)
    const parsedReceipt: ParsedReceipt = parseReceiptFromOcr(rawOcr, onStage);

    // Attach image quality warnings onto parsedReceipt so review screen surfaces them cleanly
    if (qualityReport?.warnings?.length) {
      for (const w of qualityReport.warnings) {
        if (!parsedReceipt.warnings.includes(w)) {
          parsedReceipt.warnings.unshift(w);
        }
      }
    }

    const asset: PendingScanAsset = {
      originalUri: input.uri,
      processedUri,
      fileName: input.fileName,
      mimeType: input.mimeType,
      fileSizeBytes: input.fileSizeBytes,
      source: input.source,
      qualityReport,
    };

    const session: BillScanSession = {
      id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      asset,
      parsedReceipt,
    };

    onStage?.('COMPLETE');
    return session;
  }
}
