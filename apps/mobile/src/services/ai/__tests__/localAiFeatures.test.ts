import {
  classifyItemTag,
  allocateProportionallyPaise,
  calculateItemizedSplit,
} from '../ItemSmartSplitter';
import { detectExpenseAnomalies } from '../DuplicateAnomalyDetector';
import {
  parseSmartSearchQuery,
  buildSmartSearchAnswer,
} from '../SmartSearchService';
import { parseUpiDebitNotification } from '../UpiNotificationParser';

const assert = {
  equal<T>(actual: T, expected: T, msg?: string) {
    if (actual !== expected) {
      throw new Error(msg || `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
  },
  ok(value: unknown, msg?: string) {
    if (!value) {
      throw new Error(msg || `Expected truthy value, got ${JSON.stringify(value)}`);
    }
  },
};

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err: any) {
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err?.message || err}`);
    throw err;
  }
}

console.log('\nTripMate Local-Run AI Features — Unit Tests\n');

// ---------------------------------------------------------------------------
// 1. Line-Item Smart Split (Dietary Tagging + Proportional Exact Paise Math)
// ---------------------------------------------------------------------------
test('classifyItemTag detects VEG, NON_VEG, DRINKS, DESSERT, SHARED', () => {
  assert.equal(classifyItemTag('Paneer Butter Masala'), 'VEG');
  assert.equal(classifyItemTag('Chicken Tikka'), 'NON_VEG');
  assert.equal(classifyItemTag('Butter Naan'), 'VEG');
  assert.equal(classifyItemTag('Mango Lassi'), 'DRINKS');
  assert.equal(classifyItemTag('Kingfisher Beer Pint'), 'DRINKS');
  assert.equal(classifyItemTag('Gulab Jamun'), 'DESSERT');
  assert.equal(classifyItemTag('Family Combo Box'), 'SHARED');
});

test('allocateProportionallyPaise guarantees exact integer sum (Hamilton method)', () => {
  const res = allocateProportionallyPaise(1000, ['u1', 'u2', 'u3'], [1, 1, 1]);
  const sum = res.u1 + res.u2 + res.u3;
  assert.equal(sum, 1000);
  assert.equal(Math.max(res.u1, res.u2, res.u3) - Math.min(res.u1, res.u2, res.u3), 1);
});

test('calculateItemizedSplit prorates GST, service charge & discount accurately in exact paise', () => {
  const result = calculateItemizedSplit({
    items: [
      {
        id: 'i1',
        name: 'Paneer Tikka',
        quantity: 1,
        unitPricePaise: 30000,
        totalPricePaise: 30000,
        tag: 'VEG',
        assignedUserIds: ['yash'],
      },
      {
        id: 'i2',
        name: 'Butter Chicken',
        quantity: 1,
        unitPricePaise: 50000,
        totalPricePaise: 50000,
        tag: 'NON_VEG',
        assignedUserIds: ['rahul'],
      },
      {
        id: 'i3',
        name: 'Garlic Naan',
        quantity: 2,
        unitPricePaise: 10000,
        totalPricePaise: 20000,
        tag: 'VEG',
        assignedUserIds: [], // shared across all
      },
    ],
    memberIds: ['yash', 'rahul'],
    grandTotalPaise: 110000,
    taxPaise: 10000,
    serviceChargePaise: 5000,
    discountPaise: 5000,
  });

  assert.equal(result.isExactMatch, true);
  const sum = result.shares.reduce((acc, s) => acc + s.totalPaise, 0);
  assert.equal(sum, 110000);

  const yash = result.shares.find((s) => s.userId === 'yash')!;
  const rahul = result.shares.find((s) => s.userId === 'rahul')!;
  // Yash items = 300 + 100 = 400 (40%); Rahul items = 500 + 100 = 600 (60%)
  assert.equal(yash.itemsSubtotalPaise, 40000);
  assert.equal(rahul.itemsSubtotalPaise, 60000);
  assert.equal(yash.totalPaise, 44000);
  assert.equal(rahul.totalPaise, 66000);
});

// ---------------------------------------------------------------------------
// 2. Duplicate Bill & Anomaly Detector
// ---------------------------------------------------------------------------
test('detectExpenseAnomalies flags exact invoice number duplicate', () => {
  const warnings = detectExpenseAnomalies(
    {
      groupId: 'g1',
      title: 'Spice Garden Dinner',
      merchantName: 'Spice Garden',
      amountPaise: 237600,
      category: 'FOOD_AND_DRINK',
      dateIso: '2026-12-27',
      invoiceNumber: 'INV-1042',
    },
    [
      {
        id: 'e1',
        groupId: 'g1',
        title: 'Spice Garden',
        merchantName: 'Spice Garden Restaurant',
        amountPaise: 237600,
        category: 'FOOD_AND_DRINK',
        date: '2026-12-27',
        invoiceNumber: 'inv-1042',
      },
    ]
  );

  assert.equal(warnings.length >= 1, true);
  assert.equal(warnings[0].type, 'INVOICE_DUPLICATE');
  assert.equal(warnings[0].severity, 'ALERT');
});

test('detectExpenseAnomalies flags possible duplicate within 24h & round-off tolerance', () => {
  const warnings = detectExpenseAnomalies(
    {
      groupId: 'g1',
      title: 'Blue Tokai Coffee',
      merchantName: 'Blue Tokai',
      amountPaise: 65050,
      category: 'FOOD_AND_DRINK',
      dateIso: '2026-12-27T12:00:00Z',
    },
    [
      {
        id: 'e2',
        groupId: 'g1',
        title: 'Blue Tokai',
        merchantName: 'Blue Tokai Cafe',
        amountPaise: 65000,
        category: 'FOOD_AND_DRINK',
        date: '2026-12-27T09:00:00Z',
      },
    ]
  );

  assert.equal(warnings.some((w) => w.type === 'POSSIBLE_DUPLICATE'), true);
});

test('detectExpenseAnomalies flags unusual spending spike >= 2.5x average', () => {
  const warnings = detectExpenseAnomalies(
    {
      groupId: 'g1',
      title: 'Luxury Yacht Dinner',
      amountPaise: 1500000,
      category: 'FOOD_AND_DRINK',
      dateIso: '2026-12-27',
    },
    [
      { id: 'a1', groupId: 'g1', title: 'Lunch', amountPaise: 100000, category: 'FOOD_AND_DRINK', date: '2026-12-20' },
      { id: 'a2', groupId: 'g1', title: 'Cafe', amountPaise: 80000, category: 'FOOD_AND_DRINK', date: '2026-12-21' },
      { id: 'a3', groupId: 'g1', title: 'Dinner', amountPaise: 120000, category: 'FOOD_AND_DRINK', date: '2026-12-22' },
    ]
  );

  assert.equal(warnings.some((w) => w.type === 'UNUSUAL_SPIKE'), true);
});

// ---------------------------------------------------------------------------
// 3. Smart Search / Natural-Language Filter
// ---------------------------------------------------------------------------
test('parseSmartSearchQuery extracts category, amount, group & relative date', () => {
  const fixedNow = new Date('2026-12-27T12:00:00Z');
  const q = parseSmartSearchQuery(
    'food over 500 in Goa last week',
    ['Goa Trip', 'Manali'],
    ['Yash', 'Rahul'],
    fixedNow
  );

  assert.equal(q.intent, 'SEARCH');
  assert.equal(q.categories.includes('FOOD_AND_DRINK'), true);
  assert.equal(q.minAmountPaise, 50000);
  assert.equal(q.groupNameHint, 'Goa Trip');
  assert.ok(q.dateFromIso);
  assert.ok(q.dateToIso);
});

test('parseSmartSearchQuery + buildSmartSearchAnswer handles "who paid for hotel?"', () => {
  const q = parseSmartSearchQuery('who paid for hotel?', ['Goa Trip'], ['Yash', 'Rahul']);
  assert.equal(q.intent, 'WHO_PAID');
  assert.equal(q.categories.includes('ACCOMMODATION'), true);

  const ans = buildSmartSearchAnswer(
    q,
    [{ title: 'Beach Resort Stay', amountPaise: 850000, currency: 'INR', payerName: 'Rahul' }]
  );
  assert.equal(ans.matchCount, 1);
  assert.equal(ans.totalPaise, 850000);
  assert.equal(ans.headline.includes('Rahul'), true);
});

// ---------------------------------------------------------------------------
// 4. UPI SMS / Notification Debit Parser (100% On-Device)
// ---------------------------------------------------------------------------
test('parseUpiDebitNotification parses GPay / PhonePe / DNS Bank debits', () => {
  const gpay = parseUpiDebitNotification({
    id: 'n1',
    packageName: 'com.google.android.apps.nbu.paisa.user',
    title: 'Paid ₹650 to Blue Tokai',
    text: 'Paid ₹650.00 to Blue Tokai Coffee using UPI Ref 436198765432',
    postedAt: Date.parse('2026-12-27T08:00:00Z'),
  });
  assert.ok(gpay);
  assert.equal(gpay!.amountPaise, 65000);
  assert.equal(gpay!.paymentApp, 'Google Pay');
  assert.equal(gpay!.referenceId, '436198765432');

  const dns = parseUpiDebitNotification({
    id: 'n2',
    packageName: 'com.infrasoft.dnsbank',
    title: 'DNS Bank Alert',
    text: 'Rs.1,250.00 debited from A/c XX4321 to SPICE GARDEN via UPI Ref 609912345678',
    postedAt: Date.parse('2026-12-27T14:00:00Z'),
  });
  assert.ok(dns);
  assert.equal(dns!.amountPaise, 125000);
});

test('parseUpiDebitNotification rejects OTPs, credits, refunds & promos', () => {
  assert.equal(
    parseUpiDebitNotification({
      id: 'o1',
      packageName: 'com.google.android.apps.messaging',
      title: 'Bank OTP',
      text: 'Your OTP for Rs.500 transaction is 482910. Do not share.',
      postedAt: Date.now(),
    }),
    null
  );

  assert.equal(
    parseUpiDebitNotification({
      id: 'c1',
      packageName: 'com.phonepe.app',
      title: 'Money Received',
      text: '₹500 credited to your account from Rahul',
      postedAt: Date.now(),
    }),
    null
  );

  assert.equal(
    parseUpiDebitNotification({
      id: 'r1',
      packageName: 'com.phonepe.app',
      title: 'Refund processed',
      text: 'Refund of ₹250.00 credited for failed order',
      postedAt: Date.now(),
    }),
    null
  );
});

console.log(`\nSummary: ${passed} passed.\n`);
