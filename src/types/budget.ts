export type TransactionType = 'income' | 'expense';

export type BillingCycle = 'weekly' | 'monthly' | 'quarterly' | 'annual';

export type SubscriptionStatus = 'active' | 'paused';

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'THB' | 'JPY' | 'CAD' | 'AUD';

export type NavView = 'overview' | 'transactions' | 'subscriptions' | 'goals';

export type ExpenseCategoryId =
  | 'housing'
  | 'groceries'
  | 'dining'
  | 'utilities'
  | 'subscriptions'
  | 'transport'
  | 'health'
  | 'entertainment'
  | 'shopping'
  | 'savings_transfer'
  | 'other_expense';

export type IncomeCategoryId =
  | 'salary'
  | 'freelance'
  | 'investments'
  | 'refund'
  | 'gift'
  | 'other_income';

export type GoalCategoryId =
  | 'emergency'
  | 'travel'
  | 'home'
  | 'tech'
  | 'retirement'
  | 'education';

export type CategoryId = ExpenseCategoryId | IncomeCategoryId;

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  type: TransactionType;
  color: string;
  defaultBudget?: number;
}

export interface GoalCategoryMeta {
  id: GoalCategoryId;
  label: string;
  color: string;
}

export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  title: string;
  amount: number;
  category: CategoryId;
  date: string; // YYYY-MM-DD
  notes?: string;
  subscriptionId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Subscription {
  id: string;
  userId: string;
  name: string;
  amount: number;
  billingCycle: BillingCycle;
  nextRenewalDate: string; // YYYY-MM-DD
  category: ExpenseCategoryId;
  status: SubscriptionStatus;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SavingsGoal {
  id: string;
  userId: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string; // YYYY-MM-DD
  category: GoalCategoryId;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserBudgetSettings {
  userId: string;
  displayName: string;
  currency: CurrencyCode;
  categoryBudgets: Record<ExpenseCategoryId, number>;
}

/**
 * Verbatim validation constants synchronized with firebase-blueprint.json and firestore.rules
 */
export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  CATEGORY_PATTERN: /^[a-z_]+$/,
  DATE_PATTERN: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  DISPLAY_NAME_MAX: 80,
  TRANSACTION_TITLE_MAX: 100,
  SUBSCRIPTION_NAME_MAX: 80,
  GOAL_NAME_MAX: 80,
  NOTES_MAX: 300,
  MAX_TRANSACTION_AMOUNT: 10_000_000,
  MAX_SUBSCRIPTION_AMOUNT: 1_000_000,
  MAX_GOAL_AMOUNT: 100_000_000,
} as const;

export const EXPENSE_CATEGORIES: readonly CategoryMeta[] = [
  { id: 'housing', label: 'Housing', type: 'expense', color: '#0F766E', defaultBudget: 1950 },
  { id: 'groceries', label: 'Groceries', type: 'expense', color: '#0284C7', defaultBudget: 620 },
  { id: 'dining', label: 'Dining & Coffee', type: 'expense', color: '#D97706', defaultBudget: 340 },
  { id: 'utilities', label: 'Utilities & Internet', type: 'expense', color: '#475569', defaultBudget: 260 },
  { id: 'subscriptions', label: 'Software & Media', type: 'expense', color: '#4F46E5', defaultBudget: 220 },
  { id: 'transport', label: 'Transport', type: 'expense', color: '#0D9488', defaultBudget: 240 },
  { id: 'health', label: 'Health & Fitness', type: 'expense', color: '#16A34A', defaultBudget: 180 },
  { id: 'entertainment', label: 'Entertainment', type: 'expense', color: '#EA580C', defaultBudget: 180 },
  { id: 'shopping', label: 'Shopping', type: 'expense', color: '#BE185D', defaultBudget: 250 },
  { id: 'savings_transfer', label: 'Savings Transfer', type: 'expense', color: '#15803D', defaultBudget: 800 },
  { id: 'other_expense', label: 'Other', type: 'expense', color: '#64748B', defaultBudget: 150 },
] as const;

export const INCOME_CATEGORIES: readonly CategoryMeta[] = [
  { id: 'salary', label: 'Salary', type: 'income', color: '#16A34A' },
  { id: 'freelance', label: 'Freelance', type: 'income', color: '#0F766E' },
  { id: 'investments', label: 'Dividends & Interest', type: 'income', color: '#0284C7' },
  { id: 'refund', label: 'Reimbursement', type: 'income', color: '#64748B' },
  { id: 'gift', label: 'Gift', type: 'income', color: '#D97706' },
  { id: 'other_income', label: 'Other Income', type: 'income', color: '#475569' },
] as const;

export const GOAL_CATEGORIES: readonly GoalCategoryMeta[] = [
  { id: 'emergency', label: 'Emergency Reserve', color: '#0F766E' },
  { id: 'travel', label: 'Travel', color: '#0284C7' },
  { id: 'home', label: 'Home & Living', color: '#D97706' },
  { id: 'tech', label: 'Equipment', color: '#4F46E5' },
  { id: 'retirement', label: 'Long-Term Investing', color: '#16A34A' },
  { id: 'education', label: 'Learning', color: '#EA580C' },
] as const;

export const ALL_CATEGORIES: readonly CategoryMeta[] = [
  ...EXPENSE_CATEGORIES,
  ...INCOME_CATEGORIES,
];

export const DEFAULT_CATEGORY_BUDGETS: Record<ExpenseCategoryId, number> = {
  housing: 1950,
  groceries: 620,
  dining: 340,
  utilities: 260,
  subscriptions: 220,
  transport: 240,
  health: 180,
  entertainment: 180,
  shopping: 250,
  savings_transfer: 800,
  other_expense: 150,
};

export const CURRENCY_META: Record<CurrencyCode, { symbol: string; locale: string; label: string }> = {
  USD: { symbol: '$', locale: 'en-US', label: 'USD ($)' },
  EUR: { symbol: '€', locale: 'de-DE', label: 'EUR (€)' },
  GBP: { symbol: '£', locale: 'en-GB', label: 'GBP (£)' },
  THB: { symbol: '฿', locale: 'th-TH', label: 'THB (฿)' },
  JPY: { symbol: '¥', locale: 'ja-JP', label: 'JPY (¥)' },
  CAD: { symbol: 'CA$', locale: 'en-CA', label: 'CAD (CA$)' },
  AUD: { symbol: 'A$', locale: 'en-AU', label: 'AUD (A$)' },
};

export function getCategoryMeta(id: string): CategoryMeta {
  const found = ALL_CATEGORIES.find((c) => c.id === id);
  if (found) return found;
  return { id: 'other_expense', label: 'Other', type: 'expense', color: '#64748B' };
}

export function getGoalCategoryMeta(id: string): GoalCategoryMeta {
  const found = GOAL_CATEGORIES.find((c) => c.id === id);
  if (found) return found;
  return { id: 'emergency', label: 'Savings', color: '#0F766E' };
}
