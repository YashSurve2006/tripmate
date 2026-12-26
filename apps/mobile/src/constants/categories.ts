import { MaterialCommunityIcons } from '@expo/vector-icons';

export interface ExpenseCategoryMeta {
  key: string;
  label: string;
  fullLabel: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  ionIcon: string;
  color: string;
}

export const EXPENSE_CATEGORIES: readonly ExpenseCategoryMeta[] = [
  { key: 'FOOD_AND_DRINK', label: 'Food', fullLabel: 'Food & Drinks', icon: 'silverware-fork-knife', ionIcon: 'fast-food', color: '#EA580C' },
  { key: 'TRANSPORT', label: 'Transport', fullLabel: 'Transport & Travel', icon: 'car-multiple', ionIcon: 'car', color: '#2563EB' },
  { key: 'ACCOMMODATION', label: 'Stay', fullLabel: 'Stay & Hotels', icon: 'bed', ionIcon: 'bed', color: '#7C3AED' },
  { key: 'ENTERTAINMENT', label: 'Fun', fullLabel: 'Entertainment & Fun', icon: 'movie-open', ionIcon: 'game-controller', color: '#DB2777' },
  { key: 'SHOPPING', label: 'Shopping', fullLabel: 'Shopping', icon: 'shopping', ionIcon: 'cart', color: '#059669' },
  { key: 'GROCERIES', label: 'Groceries', fullLabel: 'Groceries', icon: 'cart-outline', ionIcon: 'basket', color: '#16A34A' },
  { key: 'FLIGHTS', label: 'Flights', fullLabel: 'Flights', icon: 'airplane', ionIcon: 'airplane', color: '#0284C7' },
  { key: 'UTILITIES', label: 'Bills', fullLabel: 'Bills & Utilities', icon: 'lightning-bolt', ionIcon: 'flash', color: '#D97706' },
  { key: 'OTHER', label: 'Other', fullLabel: 'Other Expenses', icon: 'tag-outline', ionIcon: 'receipt', color: '#64748B' },
] as const;

export const EXPENSE_CATEGORY_MAP: Record<string, ExpenseCategoryMeta> = Object.fromEntries(
  EXPENSE_CATEGORIES.map((c) => [c.key, c])
);

export function getExpenseCategoryMeta(key: string): ExpenseCategoryMeta {
  return EXPENSE_CATEGORY_MAP[key] || EXPENSE_CATEGORY_MAP.OTHER;
}

export function mapExpenseCategoryToDocCategory(
  cat: string
): 'FOOD' | 'HOTEL' | 'TRANSPORT' | 'TICKETS' | 'SHOPPING' | 'UTILITIES' | 'OTHER' {
  switch (cat) {
    case 'FOOD_AND_DRINK':
    case 'GROCERIES':
      return 'FOOD';
    case 'ACCOMMODATION':
      return 'HOTEL';
    case 'TRANSPORT':
    case 'FLIGHTS':
      return 'TRANSPORT';
    case 'ENTERTAINMENT':
      return 'TICKETS';
    case 'SHOPPING':
      return 'SHOPPING';
    case 'UTILITIES':
      return 'UTILITIES';
    default:
      return 'OTHER';
  }
}
