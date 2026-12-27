import { parseReceiptFromOcr } from '../ReceiptParser';
import { OcrLine, OcrRawResult } from '../types';
import {
  calculateEqualSplit,
  calculateGroupBalances,
  formatCurrency,
  validateCustomSplit,
} from '../../../utils/finance';

let passed = 0;
let total = 0;

function assert(cond: boolean, label: string, detail?: string) {
  total++;
  if (cond) {
    console.log(`  \x1b[32m✓\x1b[0m ${label}`);
    passed++;
  } else {
    console.error(`  \x1b[31m✗ FAILED:\x1b[0m ${label}${detail ? ` (${detail})` : ''}`);
    throw new Error(`Test failed: ${label}${detail ? ` -> ${detail}` : ''}`);
  }
}

function makeRaw(rawText: string, lines?: OcrLine[], imageHeight = 1600): OcrRawResult {
  return {
    rawText,
    blocks: lines ? [{ text: rawText, boundingBox: null, lines }] : [],
    imageWidth: 1080,
    imageHeight,
    processingTimeMs: 420,
    pageCount: 1,
    engine: 'MLKIT_ON_DEVICE',
  };
}

function makeBoxLine(text: string, left: number, top: number, width: number, height: number, conf = 0.94): OcrLine {
  return {
    text,
    confidence: conf,
    boundingBox: { left, top, width, height },
    elements: [],
  };
}

console.log('\n\x1b[1m\x1b[36m=== SMART BILL SCANNER OCR PARSER TEST SUITE ===\x1b[0m\n');

// ------------------------------------------------------------------
// 1. Indian GST Restaurant Receipt (full structure + traps)
// ------------------------------------------------------------------
console.log('1. Indian GST Restaurant Receipt');
{
  const text = `
TAX INVOICE
SPICE GARDEN RESTAURANT
Shop No. 12, MG Road, Pune - 411001
Ph: +91 9876543210
GSTIN: 27ABCDE1234F1Z5
FSSAI Lic No: 11521034000999
Invoice No: INV-2026-4418
Date: 27/12/2026  Time: 08:45 PM
Table: 4   Waiter: Ramesh
--------------------------------
Item                Qty   Rate   Amount
Butter Chicken       2    450.00  900.00
Paneer Tikka         1    340.00  340.00
Butter Naan          4     60.00  240.00
Dal Makhani          1    320.00  320.00
Jeera Rice           2    200.00  400.00
--------------------------------
Subtotal                         2200.00
Service Charge @ 5%               110.00
CGST @ 2.5%                        57.75
SGST @ 2.5%                        57.75
Round Off                           0.50
GRAND TOTAL                     ₹2,426.00
Paid via UPI
Thank You! Visit Again
  `.trim();

  const parsed = parseReceiptFromOcr(makeRaw(text));
  assert(parsed.merchantName.value === 'SPICE GARDEN RESTAURANT', 'Extracts restaurant merchant name', String(parsed.merchantName.value));
  assert(parsed.totalAmountPaise.value === 242600, 'Extracts exact Grand Total ₹2,426.00 (242600 paise)', String(parsed.totalAmountPaise.value));
  assert(parsed.subtotalPaise.value === 220000, 'Distinguishes Subtotal ₹2,200.00 from Grand Total', String(parsed.subtotalPaise.value));
  assert(parsed.serviceChargePaise.value === 11000, 'Extracts Service Charge ₹110.00', String(parsed.serviceChargePaise.value));
  assert(parsed.cgstPaise.value === 5775, 'Extracts CGST ₹57.75 (not 2.5%)', String(parsed.cgstPaise.value));
  assert(parsed.sgstPaise.value === 5775, 'Extracts SGST ₹57.75 (not 2.5%)', String(parsed.sgstPaise.value));
  assert(parsed.taxPaise.value === 11550, 'Combines CGST+SGST = ₹115.50 without double-counting', String(parsed.taxPaise.value));
  assert(parsed.billDate.value === '2026-12-27', 'Parses DD/MM/YYYY date 27/12/2026', String(parsed.billDate.value));
  assert(parsed.billTime.value === '08:45 PM', 'Parses 12-hour time 08:45 PM', String(parsed.billTime.value));
  assert(parsed.invoiceNumber.value === 'INV-2026-4418', 'Extracts invoice number (not GSTIN or phone)', String(parsed.invoiceNumber.value));
  assert(parsed.gstin === '27ABCDE1234F1Z5', 'Extracts GSTIN separately', String(parsed.gstin));
  assert(parsed.currency.value === 'INR', 'Detects INR currency');
  assert(parsed.paymentMethod === 'UPI', 'Detects UPI payment method');
  assert(parsed.suggestedCategory === 'FOOD_AND_DRINK', 'Suggests FOOD_AND_DRINK category');
  assert(parsed.isArithmeticVerified === true, 'Verifies subtotal + service charge + CGST + SGST + roundOff = Grand Total');
  assert(parsed.lineItems.length === 5, 'Extracts all 5 line items', String(parsed.lineItems.length));
  assert(parsed.lineItems[0].name === 'Butter Chicken' && parsed.lineItems[0].quantity === 2 && parsed.lineItems[0].totalPricePaise === 90000, 'Parses qty, rate, and total for Butter Chicken');
}

// ------------------------------------------------------------------
// 2. Hotel Invoice (IGST + Indian comma format + 24h time)
// ------------------------------------------------------------------
console.log('\n2. Hotel Invoice (IGST & Indian Formatting)');
{
  const text = `
SEA VIEW BEACH RESORT
Candolim Beach Road, Goa 403515
Tel: 0832-2489123
GSTIN: 30AADCS1234K1Z2
Bill No: HTL/26/0892
Date: 19-12-2026
Time: 14:30
Room Tariff 2 Nights   15,000.00
Extra Bed               1,500.00
Taxable Value          16,500.00
IGST @ 12%              1,980.00
Discount                  500.00
Amount Payable         Rs. 17,980.00
Card Payment Visa
  `.trim();

  const parsed = parseReceiptFromOcr(makeRaw(text));
  assert(parsed.merchantName.value === 'SEA VIEW BEACH RESORT', 'Extracts hotel merchant name', String(parsed.merchantName.value));
  assert(parsed.totalAmountPaise.value === 1798000, 'Extracts Amount Payable ₹17,980.00', String(parsed.totalAmountPaise.value));
  assert(parsed.subtotalPaise.value === 1650000, 'Extracts Taxable Value as subtotal ₹16,500.00', String(parsed.subtotalPaise.value));
  assert(parsed.igstPaise.value === 198000, 'Extracts IGST ₹1,980.00', String(parsed.igstPaise.value));
  assert(parsed.discountPaise.value === 50000, 'Extracts Discount ₹500.00', String(parsed.discountPaise.value));
  assert(parsed.billDate.value === '2026-12-19', 'Parses DD-MM-YYYY date', String(parsed.billDate.value));
  assert(parsed.billTime.value === '02:30 PM', 'Converts 24h time 14:30 cleanly to 02:30 PM', String(parsed.billTime.value));
  assert(parsed.invoiceNumber.value === 'HTL/26/0892', 'Extracts slash invoice number', String(parsed.invoiceNumber.value));
  assert(parsed.suggestedCategory === 'ACCOMMODATION', 'Suggests ACCOMMODATION category');
  assert(parsed.isArithmeticVerified === true, 'Reconciles hotel invoice math exactly');
  assert(parsed.paymentMethod === 'CARD', 'Detects CARD payment method');
}

// ------------------------------------------------------------------
// 3. Cafe Receipt (Rs. format + Discount + No Time)
// ------------------------------------------------------------------
console.log('\n3. Cafe Receipt (No Time, Discount Applied)');
{
  const text = `
BLUE TOKAI COFFEE ROASTERS
Bandra West, Mumbai
Receipt #4421
24 Dec 2026
2 x Cappuccino  440.00
1 x Croissant   210.00
Sub Total       650.00
Promo Discount   50.00
GST 5%           30.00
Net Total       Rs.630.00
  `.trim();

  const parsed = parseReceiptFromOcr(makeRaw(text));
  assert(parsed.merchantName.value === 'BLUE TOKAI COFFEE ROASTERS', 'Extracts cafe name');
  assert(parsed.totalAmountPaise.value === 63000, 'Extracts Net Total ₹630.00', String(parsed.totalAmountPaise.value));
  assert(parsed.discountPaise.value === 5000, 'Extracts Promo Discount ₹50.00');
  assert(parsed.taxPaise.value === 3000, 'Extracts GST ₹30.00');
  assert(parsed.billDate.value === '2026-12-24', 'Parses "24 Dec 2026"');
  assert(parsed.billTime.value === null && parsed.billTime.confidenceLevel === 'NOT_DETECTED', 'Leaves missing time empty (never invents time!)');
  assert(parsed.suggestedCategory === 'FOOD_AND_DRINK', 'Suggests FOOD_AND_DRINK for cafe');
  assert(parsed.lineItems.length === 2, 'Extracts 2 cafe line items');
}

// ------------------------------------------------------------------
// 4. Shopping / Supermarket Receipt (DMart traps: Total Qty, You Saved, Cash/Change)
// ------------------------------------------------------------------
console.log('\n4. Supermarket Receipt (Cash Tendered / Change / You Saved Traps)');
{
  const text = `
DMART AVENUE SUPERMARTS
Andheri East, Mumbai 400069
GSTIN: 27AAACA8474K1Z8
Bill No: DM-99102
Date: 20/12/2026 19:12
Total Qty: 7
Total Items: 4
Sub Total           1,850.00
You Saved             240.00
Total GST             185.00
NET AMOUNT PAYABLE  2,035.00
CASH TENDERED       2,500.00
CHANGE                465.00
  `.trim();

  const parsed = parseReceiptFromOcr(makeRaw(text));
  assert(parsed.totalAmountPaise.value === 203500, 'Picks Net Amount Payable ₹2,035.00, NOT Cash Tendered ₹2,500.00!', String(parsed.totalAmountPaise.value));
  assert(parsed.discountPaise.value === 24000, 'Captures "You Saved" ₹240 as discount, NOT total');
  assert(parsed.suggestedCategory === 'GROCERIES', 'Suggests GROCERIES for DMart');
  assert(parsed.paymentMethod === 'CASH', 'Detects CASH payment');
}

// ------------------------------------------------------------------
// 5. Spatial Bounding Box Reconstruction (Left & Right Columns Separate!)
// ------------------------------------------------------------------
console.log('\n5. Spatial ML Kit Bounding Box Row Reconstruction');
{
  const lines: OcrLine[] = [
    makeBoxLine('COASTAL BISTRO GOA', 120, 80, 620, 62),
    makeBoxLine('Date: 22/12/2026', 80, 200, 340, 32),
    makeBoxLine('09:15 PM', 720, 202, 220, 30),
    makeBoxLine('Sub Total', 80, 600, 250, 34),
    makeBoxLine('2,300.00', 760, 604, 210, 32),
    makeBoxLine('CGST 2.5%', 80, 660, 240, 30),
    makeBoxLine('57.50', 810, 662, 160, 30),
    makeBoxLine('SGST 2.5%', 80, 710, 240, 30),
    makeBoxLine('57.50', 810, 711, 160, 30),
    makeBoxLine('GRAND TOTAL', 80, 790, 340, 44),
    makeBoxLine('₹2,415.00', 710, 794, 260, 42),
  ];

  const parsed = parseReceiptFromOcr(makeRaw('', lines, 1400));
  assert(parsed.merchantName.value === 'COASTAL BISTRO GOA', 'Uses font height + position for merchant');
  assert(parsed.totalAmountPaise.value === 241500, 'Reconstructs label+amount across separate X columns', String(parsed.totalAmountPaise.value));
  assert(parsed.subtotalPaise.value === 230000, 'Reconstructs subtotal across columns');
  assert(parsed.taxPaise.value === 11500, 'Reconstructs CGST+SGST across columns');
  assert(parsed.billDate.value === '2026-12-22' && parsed.billTime.value === '09:15 PM', 'Reconstructs date and time on same row');
  assert(parsed.isArithmeticVerified === true, 'Arithmetically verifies spatially reconstructed bill');
}

// ------------------------------------------------------------------
// 6. Ambiguous Multiple Totals Warning
// ------------------------------------------------------------------
console.log('\n6. Ambiguous Multiple Totals Detection');
{
  const text = `
MYSTERY OUTLET
Date: 15/12/2026
Total Bill     1,250.00
Final Total    1,480.00
  `.trim();

  const parsed = parseReceiptFromOcr(makeRaw(text));
  assert(parsed.isTotalAmbiguous === true, 'Flags ambiguity when two close unreconciled totals exist');
  assert(parsed.totalCandidates.length >= 2, 'Exposes both candidates for user selection');
}

// ------------------------------------------------------------------
// 7. Fuel Station Receipt (decimals like 12.345L must NOT leak!)
// ------------------------------------------------------------------
console.log('\n7. Fuel Station Receipt');
{
  const text = `
INDIAN OIL PETROL PUMP
NH-48 Highway
Date: 18/12/2026 07:20
Fuel: Petrol 12.345 L
Rate: 104.21
Total Amount: ₹1,286.47
UPI Paid
  `.trim();

  const parsed = parseReceiptFromOcr(makeRaw(text));
  assert(parsed.totalAmountPaise.value === 128647, 'Ignores 3-decimal fuel volume and picks ₹1,286.47', String(parsed.totalAmountPaise.value));
  assert(parsed.suggestedCategory === 'TRANSPORT', 'Suggests TRANSPORT for fuel station');
}

// ------------------------------------------------------------------
// 8. Blurry / Minimal Receipt (must NEVER fabricate missing fields!)
// ------------------------------------------------------------------
console.log('\n8. Sparse / Blurry Receipt (No Hallucination)');
{
  const text = `... unreadable ... 42`;
  const parsed = parseReceiptFromOcr(makeRaw(text));
  assert(parsed.merchantName.value === null && parsed.merchantName.confidenceLevel === 'NOT_DETECTED', 'Leaves missing merchant empty');
  assert(parsed.totalAmountPaise.value === null && parsed.totalAmountPaise.confidenceLevel === 'NOT_DETECTED', 'Leaves missing total empty (does not pick stray "42")');
  assert(parsed.billDate.value === null && parsed.billDate.confidenceLevel === 'NOT_DETECTED', 'Leaves missing date empty');
  assert(parsed.billTime.value === null && parsed.billTime.confidenceLevel === 'NOT_DETECTED', 'Leaves missing time empty');
  assert(parsed.invoiceNumber.value === null, 'Leaves missing invoice empty');
  assert(parsed.lineItems.length === 0, 'Produces zero fabricated line items');
}

// ------------------------------------------------------------------
// 9. Exact Paise Split & Balance Integration (4 of 5 members selected)
// ------------------------------------------------------------------
console.log('\n9. Exact Paise Split & Zero-Sum Balance Integration');
{
  const totalBillPaise = 245000; // ₹2,450.00
  const selectedMembers = ['yash', 'rahul', 'priya', 'sneha']; // Akash excluded!
  const splits = calculateEqualSplit(totalBillPaise, selectedMembers);
  assert(splits.length === 4, 'Splits only among 4 selected members');
  assert(splits.every((s) => s.amountPaise === 61250), 'Each member share is exactly ₹612.50 (61250 paise)');
  assert(splits.reduce((a, b) => a + b.amountPaise, 0) === totalBillPaise, 'Sum equals ₹2,450.00 exactly');

  // Odd paise remainder test: ₹1,000.00 / 3
  const oddSplits = calculateEqualSplit(100000, ['yash', 'rahul', 'priya']);
  assert(oddSplits.reduce((a, b) => a + b.amountPaise, 0) === 100000, 'Odd split ₹1,000 / 3 sums exactly to 100000 paise');

  // Custom split validation
  const customOk = validateCustomSplit(245000, [
    { userId: 'yash', amountPaise: 65000 },
    { userId: 'rahul', amountPaise: 60000 },
    { userId: 'priya', amountPaise: 60000 },
    { userId: 'sneha', amountPaise: 60000 },
  ]);
  assert(customOk.isValid && customOk.status === 'BALANCED', 'Custom split validates exactly balanced');

  const summary = calculateGroupBalances(
    ['yash', 'rahul', 'akash', 'priya', 'sneha'],
    [
      {
        id: 'exp-scan-1',
        groupId: 'grp-goa',
        title: 'ABC Restaurant',
        amount: totalBillPaise,
        currency: 'INR',
        category: 'FOOD_AND_DRINK',
        date: '2026-12-27',
        payments: [{ userId: 'yash', amount: totalBillPaise }],
        splits: splits.map((s) => ({ userId: s.userId, amount: s.amountPaise })),
      },
    ],
    []
  );
  assert(summary.isBalancedZeroSum === true, 'Group balances maintain strict zero-sum invariant');
  assert(summary.memberBalances['akash'].balance === 0, 'Excluded member Akash balance stays ₹0.00');
  assert(summary.memberBalances['yash'].balance === 183750, `Payer Yash owed ${formatCurrency(183750, 'INR')} exactly`);
}

console.log(`\n\x1b[1m\x1b[32mALL ${passed}/${total} OCR PARSER & SPLIT TESTS PASSED!\x1b[0m\n`);
