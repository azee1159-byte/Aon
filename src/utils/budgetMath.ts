import {
  BLUEPRINT_LIMITS,
  BillingCycle,
  CurrencyCode,
  CURRENCY_META,
  EXPENSE_CATEGORIES,
  ExpenseCategoryId,
  SavingsGoal,
  Subscription,
  Transaction,
  TransactionType,
} from '../types/budget';

export interface MonthlySummary {
  monthKey: string; // YYYY-MM
  totalIncome: number;
  totalExpenses: number;
  netCashFlow: number;
  savingsRate: number; // percentage 0..100 (or negative)
  transactionCount: number;
}

export type BudgetStatus = 'under' | 'near' | 'over' | 'no_limit';

export interface CategoryBreakdownItem {
  category: ExpenseCategoryId;
  label: string;
  color: string;
  spent: number;
  budget: number;
  sharePercent: number;
  utilizationPercent: number;
  status: BudgetStatus;
}

export interface MonthlyTrendPoint {
  monthKey: string;
  label: string;
  income: number;
  expenses: number;
  net: number;
}

export interface CalendarRenewalOccurrence {
  subscription: Subscription;
  date: string; // YYYY-MM-DD
  dayOfMonth: number;
  daysFromReference: number;
}

export interface CalendarStripDay {
  date: string; // YYYY-MM-DD
  weekdayShort: string;
  dayNumber: number;
  monthShort: string;
  isToday: boolean;
  renewals: CalendarRenewalOccurrence[];
  totalDue: number;
}

export interface SavingsGoalProgress {
  goal: SavingsGoal;
  percentExact: number;
  percentCapped: number;
  remaining: number;
  monthsRemaining: number;
  requiredMonthly: number;
  isCompleted: boolean;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatIsoDate(year: number, monthIndex0: number, day: number): string {
  return `${year}-${pad2(monthIndex0 + 1)}-${pad2(day)}`;
}

export function parseIsoDate(isoDate: string): { year: number; month: number; day: number } | null {
  if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(isoDate)) return null;
  const [yStr, mStr, dStr] = isoDate.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function getMonthKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function formatMonthLabel(monthKey: string, short = false): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  if (Number.isNaN(year) || monthIdx < 0 || monthIdx > 11) return monthKey;
  return `${short ? SHORT_MONTHS[monthIdx] : FULL_MONTHS[monthIdx]} ${year}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + deltaMonths, 1));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'USD', compact = false): string {
  const meta = CURRENCY_META[currency] || CURRENCY_META.USD;
  const isZeroDecimal = currency === 'JPY';
  if (compact && Math.abs(amount) >= 1000) {
    return new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency,
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(amount);
  }
  return new Intl.NumberFormat(meta.locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: isZeroDecimal ? 0 : 2,
    maximumFractionDigits: isZeroDecimal ? 0 : 2,
  }).format(amount);
}

export function formatShortDate(isoDate: string): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return isoDate;
  return `${SHORT_MONTHS[parsed.month - 1]} ${parsed.day}`;
}

export function formatFullDate(isoDate: string): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return isoDate;
  return `${SHORT_MONTHS[parsed.month - 1]} ${parsed.day}, ${parsed.year}`;
}

export function diffDaysUtc(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  if (!a || !b) return 0;
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86_400_000);
}

export function addDaysIso(isoDate: string, deltaDays: number): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return isoDate;
  const d = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + deltaDays));
  return formatIsoDate(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * Advances a date by a billing cycle, clamping end-of-month days (e.g. Jan 31 + 1 month -> Feb 28/29).
 */
export function advanceBillingDate(isoDate: string, cycle: BillingCycle, steps = 1): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return isoDate;
  if (cycle === 'weekly') {
    return addDaysIso(isoDate, 7 * steps);
  }
  const monthIncrement = cycle === 'monthly' ? 1 : cycle === 'quarterly' ? 3 : 12;
  const totalMonths = parsed.month - 1 + monthIncrement * steps;
  const targetYear = parsed.year + Math.floor(totalMonths / 12);
  const targetMonth0 = ((totalMonths % 12) + 12) % 12;
  const maxDayInTargetMonth = new Date(Date.UTC(targetYear, targetMonth0 + 1, 0)).getUTCDate();
  const clampedDay = Math.min(parsed.day, maxDayInTargetMonth);
  return formatIsoDate(targetYear, targetMonth0, clampedDay);
}

export function normalizeToMonthlyAmount(amount: number, cycle: BillingCycle): number {
  switch (cycle) {
    case 'weekly':
      return (amount * 52) / 12;
    case 'monthly':
      return amount;
    case 'quarterly':
      return amount / 3;
    case 'annual':
      return amount / 12;
  }
}

export function normalizeToAnnualAmount(amount: number, cycle: BillingCycle): number {
  switch (cycle) {
    case 'weekly':
      return amount * 52;
    case 'monthly':
      return amount * 12;
    case 'quarterly':
      return amount * 4;
    case 'annual':
      return amount;
  }
}

export function calculateMonthlySummary(transactions: Transaction[], monthKey: string): MonthlySummary {
  const monthTxs = transactions.filter((tx) => getMonthKey(tx.date) === monthKey);
  let totalIncome = 0;
  let totalExpenses = 0;

  for (const tx of monthTxs) {
    if (tx.type === 'income') {
      totalIncome += tx.amount;
    } else {
      totalExpenses += tx.amount;
    }
  }

  const netCashFlow = totalIncome - totalExpenses;
  const savingsRate = totalIncome > 0 ? (netCashFlow / totalIncome) * 100 : 0;

  return {
    monthKey,
    totalIncome: round2(totalIncome),
    totalExpenses: round2(totalExpenses),
    netCashFlow: round2(netCashFlow),
    savingsRate: Math.round(savingsRate * 10) / 10,
    transactionCount: monthTxs.length,
  };
}

export function calculateCategoryBreakdown(
  transactions: Transaction[],
  monthKey: string,
  categoryBudgets: Partial<Record<ExpenseCategoryId, number>>,
): CategoryBreakdownItem[] {
  const expenseTxs = transactions.filter(
    (tx) => tx.type === 'expense' && getMonthKey(tx.date) === monthKey,
  );
  const spentMap = new Map<ExpenseCategoryId, number>();
  let totalSpent = 0;

  for (const tx of expenseTxs) {
    const cat = tx.category as ExpenseCategoryId;
    spentMap.set(cat, (spentMap.get(cat) ?? 0) + tx.amount);
    totalSpent += tx.amount;
  }

  const items: CategoryBreakdownItem[] = [];
  for (const meta of EXPENSE_CATEGORIES) {
    const id = meta.id as ExpenseCategoryId;
    const spent = round2(spentMap.get(id) ?? 0);
    const budget = round2(categoryBudgets[id] ?? 0);
    if (spent === 0 && budget === 0) continue;

    const sharePercent = totalSpent > 0 ? Math.round((spent / totalSpent) * 1000) / 10 : 0;
    const utilizationPercent = budget > 0 ? Math.round((spent / budget) * 1000) / 10 : 0;

    let status: BudgetStatus = 'no_limit';
    if (budget > 0) {
      if (spent > budget) status = 'over';
      else if (utilizationPercent >= 85) status = 'near';
      else status = 'under';
    }

    items.push({
      category: id,
      label: meta.label,
      color: meta.color,
      spent,
      budget,
      sharePercent,
      utilizationPercent,
      status,
    });
  }

  return items.sort((a, b) => b.spent - a.spent || b.budget - a.budget);
}

export function calculateSixMonthTrend(
  transactions: Transaction[],
  endMonthKey: string,
  monthsCount = 6,
): MonthlyTrendPoint[] {
  const points: MonthlyTrendPoint[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    const mk = shiftMonthKey(endMonthKey, -i);
    const summary = calculateMonthlySummary(transactions, mk);
    const [, mStr] = mk.split('-');
    const monthLabel = SHORT_MONTHS[Number(mStr) - 1] ?? mk;
    points.push({
      monthKey: mk,
      label: monthLabel,
      income: summary.totalIncome,
      expenses: summary.totalExpenses,
      net: summary.netCashFlow,
    });
  }
  return points;
}

export function calculateSubscriptionMetrics(subscriptions: Subscription[], referenceIsoDate: string) {
  const active = subscriptions.filter((s) => s.status === 'active');
  const monthlyEquivalent = round2(
    active.reduce((sum, s) => sum + normalizeToMonthlyAmount(s.amount, s.billingCycle), 0),
  );
  const annualEquivalent = round2(
    active.reduce((sum, s) => sum + normalizeToAnnualAmount(s.amount, s.billingCycle), 0),
  );

  const dueNext7Days = projectRenewalsInRange(
    active,
    referenceIsoDate,
    addDaysIso(referenceIsoDate, 7),
    referenceIsoDate,
  );
  const dueNext7Total = round2(dueNext7Days.reduce((sum, r) => sum + r.subscription.amount, 0));

  return {
    activeCount: active.length,
    pausedCount: subscriptions.length - active.length,
    monthlyEquivalent,
    annualEquivalent,
    dueNext7Count: dueNext7Days.length,
    dueNext7Total,
  };
}

/**
 * Projects all renewal occurrences for active subscriptions between startIso and endIso (inclusive).
 */
export function projectRenewalsInRange(
  subscriptions: Subscription[],
  startIso: string,
  endIso: string,
  referenceIsoDate: string,
): CalendarRenewalOccurrence[] {
  const occurrences: CalendarRenewalOccurrence[] = [];

  for (const sub of subscriptions) {
    if (sub.status !== 'active') continue;
    if (!parseIsoDate(sub.nextRenewalDate)) continue;

    let cursor = sub.nextRenewalDate;
    let safety = 0;

    // Walk backwards if nextRenewalDate is past endIso (to show historical/selected-month dates)
    while (cursor > endIso && safety < 24) {
      cursor = advanceBillingDate(cursor, sub.billingCycle, -1);
      safety++;
    }
    // Walk forwards until cursor >= startIso
    safety = 0;
    while (cursor < startIso && safety < 120) {
      cursor = advanceBillingDate(cursor, sub.billingCycle, 1);
      safety++;
    }

    // Collect every occurrence within [startIso, endIso]
    safety = 0;
    while (cursor >= startIso && cursor <= endIso && safety < 40) {
      const parsed = parseIsoDate(cursor);
      if (parsed) {
        occurrences.push({
          subscription: sub,
          date: cursor,
          dayOfMonth: parsed.day,
          daysFromReference: diffDaysUtc(referenceIsoDate, cursor),
        });
      }
      cursor = advanceBillingDate(cursor, sub.billingCycle, 1);
      safety++;
    }
  }

  return occurrences.sort((a, b) => a.date.localeCompare(b.date) || b.subscription.amount - a.subscription.amount);
}

/**
 * Builds an interactive horizontal calendar strip of `dayCount` days starting at `startIso`.
 */
export function buildRenewalCalendarStrip(
  subscriptions: Subscription[],
  startIso: string,
  dayCount: number,
  todayIso: string,
): CalendarStripDay[] {
  const endIso = addDaysIso(startIso, dayCount - 1);
  const occurrences = projectRenewalsInRange(subscriptions, startIso, endIso, todayIso);
  const byDate = new Map<string, CalendarRenewalOccurrence[]>();

  for (const occ of occurrences) {
    const existing = byDate.get(occ.date) ?? [];
    existing.push(occ);
    byDate.set(occ.date, existing);
  }

  const days: CalendarStripDay[] = [];
  for (let i = 0; i < dayCount; i++) {
    const iso = addDaysIso(startIso, i);
    const parsed = parseIsoDate(iso)!;
    const utcDate = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
    const dayRenewals = byDate.get(iso) ?? [];
    const totalDue = round2(dayRenewals.reduce((sum, r) => sum + r.subscription.amount, 0));

    days.push({
      date: iso,
      weekdayShort: SHORT_WEEKDAYS[utcDate.getUTCDay()],
      dayNumber: parsed.day,
      monthShort: SHORT_MONTHS[parsed.month - 1],
      isToday: iso === todayIso,
      renewals: dayRenewals,
      totalDue,
    });
  }

  return days;
}

export function calculateSavingsGoalProgress(
  goal: SavingsGoal,
  referenceIsoDate: string,
): SavingsGoalProgress {
  const safeTarget = Math.max(goal.targetAmount, 0.01);
  const percentExact = Math.round((goal.currentAmount / safeTarget) * 1000) / 10;
  const percentCapped = Math.min(100, Math.max(0, percentExact));
  const remaining = round2(Math.max(0, goal.targetAmount - goal.currentAmount));
  const isCompleted = goal.currentAmount >= goal.targetAmount;

  const daysUntilTarget = diffDaysUtc(referenceIsoDate, goal.targetDate);
  const monthsRemaining = Math.max(1, Math.ceil(daysUntilTarget / 30.4375));
  const requiredMonthly = isCompleted ? 0 : round2(remaining / monthsRemaining);

  return {
    goal,
    percentExact,
    percentCapped,
    remaining,
    monthsRemaining: daysUntilTarget <= 0 ? 0 : monthsRemaining,
    requiredMonthly,
    isCompleted,
  };
}

export function validateTransactionInput(input: {
  type: TransactionType;
  title: string;
  amount: string | number;
  category: string;
  date: string;
  notes?: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  const trimmedTitle = input.title.trim();
  const numAmount = typeof input.amount === 'number' ? input.amount : Number(input.amount);
  const trimmedNotes = (input.notes ?? '').trim();

  if (!trimmedTitle) {
    errors.title = 'Enter a merchant or description.';
  } else if (trimmedTitle.length > BLUEPRINT_LIMITS.TRANSACTION_TITLE_MAX) {
    errors.title = `Keep title under ${BLUEPRINT_LIMITS.TRANSACTION_TITLE_MAX} characters.`;
  }

  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    errors.amount = 'Enter an amount greater than 0.';
  } else if (numAmount > BLUEPRINT_LIMITS.MAX_TRANSACTION_AMOUNT) {
    errors.amount = 'Amount exceeds maximum allowed value.';
  }

  if (!input.category || !BLUEPRINT_LIMITS.CATEGORY_PATTERN.test(input.category)) {
    errors.category = 'Select a valid category.';
  }

  if (!parseIsoDate(input.date)) {
    errors.date = 'Enter a valid date (YYYY-MM-DD).';
  }

  if (trimmedNotes.length > BLUEPRINT_LIMITS.NOTES_MAX) {
    errors.notes = `Keep notes under ${BLUEPRINT_LIMITS.NOTES_MAX} characters.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateSubscriptionInput(input: {
  name: string;
  amount: string | number;
  billingCycle: BillingCycle;
  nextRenewalDate: string;
  category: string;
  notes?: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  const trimmedName = input.name.trim();
  const numAmount = typeof input.amount === 'number' ? input.amount : Number(input.amount);
  const trimmedNotes = (input.notes ?? '').trim();

  if (!trimmedName) {
    errors.name = 'Enter a subscription name.';
  } else if (trimmedName.length > BLUEPRINT_LIMITS.SUBSCRIPTION_NAME_MAX) {
    errors.name = `Keep name under ${BLUEPRINT_LIMITS.SUBSCRIPTION_NAME_MAX} characters.`;
  }

  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    errors.amount = 'Enter a charge amount greater than 0.';
  } else if (numAmount > BLUEPRINT_LIMITS.MAX_SUBSCRIPTION_AMOUNT) {
    errors.amount = 'Amount exceeds maximum allowed value.';
  }

  if (!parseIsoDate(input.nextRenewalDate)) {
    errors.nextRenewalDate = 'Enter a valid next renewal date.';
  }

  if (!input.category || !BLUEPRINT_LIMITS.CATEGORY_PATTERN.test(input.category)) {
    errors.category = 'Select a valid category.';
  }

  if (trimmedNotes.length > BLUEPRINT_LIMITS.NOTES_MAX) {
    errors.notes = `Keep notes under ${BLUEPRINT_LIMITS.NOTES_MAX} characters.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateSavingsGoalInput(input: {
  name: string;
  targetAmount: string | number;
  currentAmount: string | number;
  targetDate: string;
  notes?: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  const trimmedName = input.name.trim();
  const numTarget = typeof input.targetAmount === 'number' ? input.targetAmount : Number(input.targetAmount);
  const numCurrent =
    typeof input.currentAmount === 'number' ? input.currentAmount : Number(input.currentAmount);
  const trimmedNotes = (input.notes ?? '').trim();

  if (!trimmedName) {
    errors.name = 'Enter a goal name.';
  } else if (trimmedName.length > BLUEPRINT_LIMITS.GOAL_NAME_MAX) {
    errors.name = `Keep name under ${BLUEPRINT_LIMITS.GOAL_NAME_MAX} characters.`;
  }

  if (!Number.isFinite(numTarget) || numTarget <= 0) {
    errors.targetAmount = 'Enter a target amount greater than 0.';
  } else if (numTarget > BLUEPRINT_LIMITS.MAX_GOAL_AMOUNT) {
    errors.targetAmount = 'Target exceeds maximum allowed value.';
  }

  if (!Number.isFinite(numCurrent) || numCurrent < 0) {
    errors.currentAmount = 'Current saved amount cannot be negative.';
  } else if (numCurrent > BLUEPRINT_LIMITS.MAX_GOAL_AMOUNT) {
    errors.currentAmount = 'Current saved amount exceeds maximum allowed value.';
  }

  if (!parseIsoDate(input.targetDate)) {
    errors.targetDate = 'Enter a valid target date.';
  }

  if (trimmedNotes.length > BLUEPRINT_LIMITS.NOTES_MAX) {
    errors.notes = `Keep notes under ${BLUEPRINT_LIMITS.NOTES_MAX} characters.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function transactionsToCsv(transactions: Transaction[]): string {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const header = ['Date', 'Type', 'Title', 'Category', 'Amount', 'Notes'].join(',');
  const rows = transactions.map((tx) =>
    [
      escape(tx.date),
      escape(tx.type),
      escape(tx.title),
      escape(tx.category),
      escape(tx.type === 'expense' ? -tx.amount : tx.amount),
      escape(tx.notes ?? ''),
    ].join(','),
  );
  return [header, ...rows].join('\n');
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
