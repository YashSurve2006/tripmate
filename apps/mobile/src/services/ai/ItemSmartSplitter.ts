import { ItemDietaryTag, ItemizedSplitResult, MemberItemizedShare, SmartSplitItem } from './types';

const TAG_RULES: Array<{ tag: ItemDietaryTag; regex: RegExp }> = [
  {
    tag: 'DRINKS',
    regex:
      /\b(beer|wine|whisky|whiskey|vodka|rum|gin|cocktail|mocktail|mojito|margarita|shot|peg|pint|pitcher|coke|pepsi|sprite|fanta|soda|cola|limca|thumbs\s*up|thums\s*up|juice|shake|milkshake|smoothie|lassi|buttermilk|chaas|coffee|cappuccino|latte|espresso|americano|tea|chai|iced\s*tea|lemonade|water|bisleri|kinley|aquafina|red\s*bull|drink|beverage|cooler)\b/i,
  },
  {
    tag: 'DESSERT',
    regex:
      /\b(ice\s*cream|sundae|brownie|cake|pastry|cheesecake|gulab\s*jamun|rasmalai|rasgulla|kulfi|halwa|kheer|tiramisu|waffle|pancake|donut|cookie|mousse|pudding|falooda|dessert|sweet|mithai|croissant|muffin)\b/i,
  },
  {
    tag: 'NON_VEG',
    regex:
      /\b(chicken|mutton|lamb|goat|beef|pork|bacon|ham|sausage|fish|prawn|prawns|shrimp|crab|lobster|squid|calamari|salmon|tuna|surmai|pomfret|bombil|egg|eggs|omelette|omelet|bhurji|keema|kebab|kabab|tikka\s*non|tandoori\s*chicken|butter\s*chicken|biryani\s*chicken|non[\s\-]?veg|seafood|wings|nuggets|burger\s*chicken|meat|steak)\b/i,
  },
  {
    tag: 'VEG',
    regex:
      /\b(paneer|dal|daal|rajma|chole|chana|aloo|gobi|bhindi|palak|matar|mushroom|kofta|korma|kadhai|kadai|sabzi|sabji|subzi|veg\b|vegetable|vegetarian|salad|raita|roti|naan|kulcha|paratha|chapati|bhakri|rice|pulao|jeera|dosa|idli|vada|uttapam|poha|upma|pav\s*bhaji|chutney|sambar|maggi|pasta|pizza\s*margherita|margherita|fries|nachos|corn|tofu|soup\s*tomato|manchurian|crispy\s*veg|papad)\b/i,
  },
];

/**
 * Classifies an extracted receipt line item locally using Indian restaurant/cafe vocabulary.
 * Defaults to `SHARED` for uncategorized items (e.g., water, cover charge, combos) so users can adjust in one tap.
 */
export function classifyItemTag(itemName: string): ItemDietaryTag {
  const name = (itemName || '').trim();
  if (!name) return 'SHARED';

  // Check Drinks & Dessert first so "Chicken Soup" vs "Mango Lassi" never collide
  for (const rule of TAG_RULES) {
    if (rule.regex.test(name)) {
      return rule.tag;
    }
  }
  return 'SHARED';
}

export const ITEM_TAG_META: Record<
  ItemDietaryTag,
  { label: string; color: string; bgLight: string; bgDark: string }
> = {
  VEG: {
    label: 'Veg',
    color: '#16A34A',
    bgLight: '#DCFCE7',
    bgDark: 'rgba(22, 163, 74, 0.22)',
  },
  NON_VEG: {
    label: 'Non-Veg',
    color: '#DC2626',
    bgLight: '#FEE2E2',
    bgDark: 'rgba(220, 38, 38, 0.22)',
  },
  DRINKS: {
    label: 'Drinks',
    color: '#0284C7',
    bgLight: '#E0F2FE',
    bgDark: 'rgba(2, 132, 199, 0.22)',
  },
  DESSERT: {
    label: 'Dessert',
    color: '#DB2777',
    bgLight: '#FCE7F3',
    bgDark: 'rgba(219, 39, 119, 0.22)',
  },
  SHARED: {
    label: 'Shared',
    color: '#7C3AED',
    bgLight: '#EDE9FE',
    bgDark: 'rgba(124, 58, 237, 0.22)',
  },
};

/**
 * Largest-remainder integer apportionment (Hamilton method).
 * Splits `totalPaise` proportionally across weights and guarantees exact sum === totalPaise.
 */
export function allocateProportionallyPaise(
  totalPaise: number,
  userIds: string[],
  weights: number[]
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const uid of userIds) result[uid] = 0;

  if (userIds.length === 0 || totalPaise === 0) return result;

  const isNegative = totalPaise < 0;
  const absTotal = Math.abs(totalPaise);
  const weightSum = weights.reduce((acc, w) => acc + Math.max(0, w), 0);

  // If all weights are zero, split evenly
  const effectiveWeights = weightSum > 0 ? weights.map((w) => Math.max(0, w)) : userIds.map(() => 1);
  const effectiveSum = weightSum > 0 ? weightSum : userIds.length;

  const entries = userIds.map((userId, idx) => {
    const exact = (absTotal * effectiveWeights[idx]) / effectiveSum;
    const floored = Math.floor(exact);
    return { userId, floored, remainder: exact - floored };
  });

  let remainderPaise = absTotal - entries.reduce((acc, e) => acc + e.floored, 0);

  // Distribute remaining paise deterministically by largest fractional remainder, then userId
  const order = [...entries].sort(
    (a, b) => b.remainder - a.remainder || a.userId.localeCompare(b.userId)
  );
  for (let i = 0; i < remainderPaise && i < order.length; i++) {
    order[i].floored += 1;
  }

  for (const e of entries) {
    result[e.userId] = isNegative ? -e.floored : e.floored;
  }
  return result;
}

/**
 * Calculates exact per-member totals from item-by-item assignments, proportionally
 * distributing GST/Tax, Service Charge, Discount, and any unitemized residual so that
 * `sum(memberShares) === grandTotalPaise` down to the exact single paisa!
 */
export function calculateItemizedSplit(params: {
  items: SmartSplitItem[];
  memberIds: string[];
  grandTotalPaise: number;
  taxPaise?: number;
  serviceChargePaise?: number;
  discountPaise?: number;
}): ItemizedSplitResult {
  const {
    items,
    memberIds,
    grandTotalPaise,
    taxPaise = 0,
    serviceChargePaise = 0,
    discountPaise = 0,
  } = params;

  const sortedIds = [...new Set(memberIds)].sort();
  if (sortedIds.length === 0 || grandTotalPaise <= 0) {
    return {
      shares: [],
      itemsSubtotalPaise: 0,
      grandTotalPaise: Math.max(0, grandTotalPaise),
      isExactMatch: false,
    };
  }

  const itemSubtotalByUser: Record<string, number> = {};
  const itemCountByUser: Record<string, number> = {};
  for (const uid of sortedIds) {
    itemSubtotalByUser[uid] = 0;
    itemCountByUser[uid] = 0;
  }

  let itemsSubtotalPaise = 0;

  for (const item of items) {
    if (item.totalPricePaise <= 0) continue;
    itemsSubtotalPaise += item.totalPricePaise;

    // Empty assignment OR tag === SHARED with empty list => split evenly across all selected members
    const assigned = item.assignedUserIds.filter((uid) => sortedIds.includes(uid));
    const participants = assigned.length > 0 ? [...assigned].sort() : sortedIds;

    const n = participants.length;
    const base = Math.floor(item.totalPricePaise / n);
    const rem = item.totalPricePaise - base * n;

    participants.forEach((uid, idx) => {
      itemSubtotalByUser[uid] += base + (idx < rem ? 1 : 0);
      itemCountByUser[uid] += 1;
    });
  }

  const weights = sortedIds.map((uid) => itemSubtotalByUser[uid]);

  // Proportionally allocate tax, service charge, and discount based on each member's item subtotal
  const taxByUser = allocateProportionallyPaise(Math.max(0, taxPaise), sortedIds, weights);
  const serviceByUser = allocateProportionallyPaise(
    Math.max(0, serviceChargePaise),
    sortedIds,
    weights
  );
  const discountByUser = allocateProportionallyPaise(
    Math.max(0, discountPaise),
    sortedIds,
    weights
  );

  // Reconcile any remaining gap (unitemized dishes, round-off, edited grand total) proportionally
  const preAdjustmentSum = sortedIds.reduce(
    (acc, uid) =>
      acc +
      itemSubtotalByUser[uid] +
      taxByUser[uid] +
      serviceByUser[uid] -
      discountByUser[uid],
    0
  );
  const adjustmentDelta = grandTotalPaise - preAdjustmentSum;
  const adjustmentByUser = allocateProportionallyPaise(adjustmentDelta, sortedIds, weights);

  const shares: MemberItemizedShare[] = sortedIds.map((userId) => {
    const sub = itemSubtotalByUser[userId];
    const tax = taxByUser[userId];
    const svc = serviceByUser[userId];
    const disc = discountByUser[userId];
    const adj = adjustmentByUser[userId];
    return {
      userId,
      itemsSubtotalPaise: sub,
      taxSharePaise: tax,
      serviceChargeSharePaise: svc,
      discountSharePaise: disc,
      adjustmentPaise: adj,
      totalPaise: sub + tax + svc - disc + adj,
      itemCount: itemCountByUser[userId],
    };
  });

  const finalSum = shares.reduce((acc, s) => acc + s.totalPaise, 0);

  return {
    shares,
    itemsSubtotalPaise,
    grandTotalPaise,
    isExactMatch: finalSum === grandTotalPaise,
  };
}
