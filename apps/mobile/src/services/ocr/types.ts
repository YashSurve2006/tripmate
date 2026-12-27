export type ConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW' | 'NOT_DETECTED';

export type ScanSource = 'CAMERA' | 'DOCUMENT_SCANNER' | 'GALLERY' | 'PDF' | 'MANUAL';

export type ProcessingStage =
  | 'IDLE'
  | 'PREPARING_IMAGE'
  | 'DETECTING_TEXT'
  | 'EXTRACTING_MERCHANT'
  | 'IDENTIFYING_AMOUNT'
  | 'DETECTING_DATETIME'
  | 'ANALYZING_TAX_ITEMS'
  | 'PREPARING_EXPENSE'
  | 'COMPLETE'
  | 'ERROR';

export interface OcrBoundingBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface OcrElement {
  text: string;
  confidence: number | null;
  boundingBox: OcrBoundingBox | null;
}

export interface OcrLine {
  text: string;
  confidence: number | null;
  boundingBox: OcrBoundingBox | null;
  elements: OcrElement[];
}

export interface OcrBlock {
  text: string;
  boundingBox: OcrBoundingBox | null;
  lines: OcrLine[];
}

export interface OcrRawResult {
  rawText: string;
  blocks: OcrBlock[];
  imageWidth: number;
  imageHeight: number;
  processingTimeMs: number;
  pageCount: number;
  engine: 'MLKIT_ON_DEVICE' | 'MLKIT_PDF_RENDERER';
}

export interface ImageQualityReport {
  width: number;
  height: number;
  sharpnessScore: number; // Higher is sharper (Laplacian variance proxy)
  brightness: number; // 0..255 average luminance
  contrast: number; // Standard deviation of luminance
  isBlurry: boolean;
  isTooDark: boolean;
  isOverexposed: boolean;
  isLowResolution: boolean;
  isLowContrast: boolean;
  warnings: string[];
  overallScore: number; // 0..1
}

export interface EnhanceImageOptions {
  rotateDegrees?: number;
  contrast?: number; // e.g., 1.25
  brightness?: number; // offset -255..255
  grayscale?: boolean;
  maxDimension?: number; // default 2200
  crop?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface EnhanceImageResult {
  uri: string;
  width: number;
  height: number;
  fileSizeBytes: number;
}

export interface ExtractedField<T> {
  value: T | null;
  confidence: number; // 0..1
  confidenceLevel: ConfidenceLevel;
  sourceText?: string;
  reason?: string;
}

export interface AmountCandidate {
  amountPaise: number;
  label: string;
  sourceLine: string;
  score: number;
  confidence: number;
  isReconciled: boolean;
}

export interface ReceiptLineItem {
  id: string;
  name: string;
  quantity: number;
  unitPricePaise: number | null;
  totalPricePaise: number;
  confidence: number;
  confidenceLevel: ConfidenceLevel;
  sourceText: string;
}

export interface ParsedReceipt {
  merchantName: ExtractedField<string>;
  expenseTitle: ExtractedField<string>;
  totalAmountPaise: ExtractedField<number>;
  subtotalPaise: ExtractedField<number>;
  taxPaise: ExtractedField<number>;
  cgstPaise: ExtractedField<number>;
  sgstPaise: ExtractedField<number>;
  igstPaise: ExtractedField<number>;
  serviceChargePaise: ExtractedField<number>;
  discountPaise: ExtractedField<number>;
  roundOffPaise: ExtractedField<number>;
  billDate: ExtractedField<string>; // YYYY-MM-DD
  billTime: ExtractedField<string>; // e.g. "08:45 PM" or "20:45"
  invoiceNumber: ExtractedField<string>;
  currency: ExtractedField<string>; // "INR", "USD", etc.
  gstin: string | null;
  paymentMethod: string | null; // "UPI" | "CARD" | "CASH" | null
  suggestedCategory: string;
  categoryReason: string;
  lineItems: ReceiptLineItem[];
  totalCandidates: AmountCandidate[];
  isTotalAmbiguous: boolean;
  reconciliationWarning: string | null;
  isArithmeticVerified: boolean;
  overallConfidence: number; // 0..1
  overallConfidenceLevel: ConfidenceLevel;
  warnings: string[];
  rawText: string;
  reconstructedLines: string[];
  ocrMeta: {
    engine: string;
    processingTimeMs: number;
    pageCount: number;
    imageWidth: number;
    imageHeight: number;
  };
}

export interface PendingScanAsset {
  originalUri: string;
  processedUri: string | null;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  source: ScanSource;
  qualityReport: ImageQualityReport | null;
}

export interface BillScanSession {
  id: string;
  createdAt: string;
  asset: PendingScanAsset;
  parsedReceipt: ParsedReceipt;
}

export interface OcrAvailability {
  available: boolean;
  mlKitText: boolean;
  documentScanner: boolean;
  pdfRenderer: boolean;
  platform: string;
}

export const PROCESSING_STAGE_LABELS: Record<ProcessingStage, string> = {
  IDLE: 'Ready to scan',
  PREPARING_IMAGE: 'Preparing receipt image',
  DETECTING_TEXT: 'Detecting text',
  EXTRACTING_MERCHANT: 'Extracting merchant information',
  IDENTIFYING_AMOUNT: 'Identifying bill amount',
  DETECTING_DATETIME: 'Detecting date and time',
  ANALYZING_TAX_ITEMS: 'Analysing tax and individual items',
  PREPARING_EXPENSE: 'Preparing expense details',
  COMPLETE: 'Extraction complete',
  ERROR: 'Scan failed',
};
