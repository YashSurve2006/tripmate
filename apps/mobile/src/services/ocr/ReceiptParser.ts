import {
  extractAmounts,
  extractCurrency,
  extractDateAndTime,
  extractGstin,
  extractInvoiceNumber,
  extractLineItems,
  extractMerchantName,
  makeField,
  reconstructRows,
  scoreToConfidenceLevel,
  suggestCategory,
} from './ReceiptExtractor';
import { OcrLine, OcrRawResult, ParsedReceipt, ProcessingStage } from './types';

export interface ParseProgressCallback {
  (stage: ProcessingStage): void;
}

/**
 * Flatten ML Kit blocks into a single line stream for spatial row reconstruction.
 */
function flattenLines(ocrResult: OcrRawResult): OcrLine[] {
  const lines: OcrLine[] = [];
  if (ocrResult.blocks && ocrResult.blocks.length > 0) {
    for (const block of ocrResult.blocks) {
      for (const line of block.lines) {
        if (line.text && line.text.trim().length > 0) {
          lines.push(line);
        }
      }
    }
  }

  // Fallback to rawText splitting if blocks are absent
  if (lines.length === 0 && ocrResult.rawText && ocrResult.rawText.trim().length > 0) {
    return ocrResult.rawText
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((text) => ({
        text,
        confidence: null,
        boundingBox: null,
        elements: [],
      }));
  }

  return lines;
}

/**
 * Intelligent Receipt Parser — turns raw ML Kit OCR output into structured,
 * confidence-scored financial fields without inventing missing data.
 */
export function parseReceiptFromOcr(
  ocrResult: OcrRawResult,
  onStage?: ParseProgressCallback
): ParsedReceipt {
  const flatLines = flattenLines(ocrResult);
  const rows = reconstructRows(flatLines);
  const reconstructedLines = rows.map((r) => r.text);
  const effectiveRawText =
    ocrResult.rawText && ocrResult.rawText.trim().length > 0
      ? ocrResult.rawText
      : reconstructedLines.join('\n');

  onStage?.('EXTRACTING_MERCHANT');
  const merchantName = extractMerchantName(rows, ocrResult.imageHeight || 0);
  const gstin = extractGstin(effectiveRawText);
  const currency = extractCurrency(effectiveRawText);

  onStage?.('IDENTIFYING_AMOUNT');
  const amounts = extractAmounts(rows, effectiveRawText);

  onStage?.('DETECTING_DATETIME');
  const { billDate, billTime } = extractDateAndTime(rows);
  const invoiceNumber = extractInvoiceNumber(rows, gstin);

  onStage?.('ANALYZING_TAX_ITEMS');
  const lineItems = extractLineItems(
    rows,
    amounts.subtotalPaise.value,
    amounts.totalAmountPaise.value
  );

  // Cross-check line item sum against subtotal when both exist
  let isArithmeticVerified = amounts.isArithmeticVerified;
  let reconciliationWarning = amounts.reconciliationWarning;

  if (lineItems.length >= 2 && amounts.subtotalPaise.value && amounts.subtotalPaise.value > 0) {
    const lineSum = lineItems.reduce((acc, item) => acc + item.totalPricePaise, 0);
    if (Math.abs(lineSum - amounts.subtotalPaise.value) <= 100) {
      isArithmeticVerified = true;
    }
  }

  const categorySuggestion = suggestCategory(merchantName.value, effectiveRawText, lineItems);

  const expenseTitle = categorySuggestion.titleSuggestion
    ? makeField(
        categorySuggestion.titleSuggestion,
        merchantName.value ? Math.max(0.5, merchantName.confidence) : 0.45,
        merchantName.sourceText,
        merchantName.value ? 'Derived from merchant name' : 'Suggested from receipt keywords'
      )
    : makeField<string>(null, 0, undefined, 'Enter a short title for this expense');

  const warnings: string[] = [];
  if (!merchantName.value) {
    warnings.push('Merchant name was not clearly detected — please enter it manually.');
  }
  if (!amounts.totalAmountPaise.value) {
    warnings.push('Final payable total was not detected — please enter the bill total.');
  } else if (amounts.totalAmountPaise.confidenceLevel === 'LOW') {
    warnings.push('Total amount has low confidence — please verify against the receipt image.');
  }
  if (reconciliationWarning) {
    warnings.push(reconciliationWarning);
  }
  if (!billDate.value) {
    warnings.push('Bill date was not detected — please verify or pick the correct date.');
  }
  if (effectiveRawText.trim().length < 25) {
    warnings.push('Very little text was detected. Consider retaking the photo with better lighting.');
  }

  // Weighted overall confidence score
  const weights: Array<{ score: number; weight: number }> = [
    { score: amounts.totalAmountPaise.confidence, weight: 0.45 },
    { score: merchantName.confidence, weight: 0.25 },
    { score: billDate.confidence, weight: 0.15 },
    { score: billTime.confidence, weight: 0.05 },
    { score: amounts.taxPaise.value ? amounts.taxPaise.confidence : 0, weight: 0.05 },
    { score: invoiceNumber.value ? invoiceNumber.confidence : 0, weight: 0.05 },
  ];

  const activeWeight = weights.reduce((acc, w) => acc + (w.weight > 0 ? w.weight : 0), 0);
  // Normalize over primary fields (total + merchant + date always count even if missing!)
  const weightedSum = weights.reduce((acc, w) => acc + w.score * w.weight, 0);
  const overallConfidence = activeWeight > 0 ? Number((weightedSum / activeWeight).toFixed(2)) : 0;

  onStage?.('PREPARING_EXPENSE');

  return {
    merchantName,
    expenseTitle,
    totalAmountPaise: amounts.totalAmountPaise,
    subtotalPaise: amounts.subtotalPaise,
    taxPaise: amounts.taxPaise,
    cgstPaise: amounts.cgstPaise,
    sgstPaise: amounts.sgstPaise,
    igstPaise: amounts.igstPaise,
    serviceChargePaise: amounts.serviceChargePaise,
    discountPaise: amounts.discountPaise,
    roundOffPaise: amounts.roundOffPaise,
    billDate,
    billTime,
    invoiceNumber,
    currency,
    gstin,
    paymentMethod: amounts.paymentMethod,
    suggestedCategory: categorySuggestion.category,
    categoryReason: categorySuggestion.reason,
    lineItems,
    totalCandidates: amounts.totalCandidates,
    isTotalAmbiguous: amounts.isTotalAmbiguous,
    reconciliationWarning,
    isArithmeticVerified,
    overallConfidence,
    overallConfidenceLevel: scoreToConfidenceLevel(
      overallConfidence,
      Boolean(amounts.totalAmountPaise.value || merchantName.value || effectiveRawText.trim().length > 0)
    ),
    warnings,
    rawText: effectiveRawText,
    reconstructedLines,
    ocrMeta: {
      engine: ocrResult.engine,
      processingTimeMs: ocrResult.processingTimeMs,
      pageCount: ocrResult.pageCount,
      imageWidth: ocrResult.imageWidth,
      imageHeight: ocrResult.imageHeight,
    },
  };
}
