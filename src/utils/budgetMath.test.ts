import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceBillingDate,
  buildRenewalCalendarStrip,
  calculateCategoryBreakdown,
  calculateMonthlySummary,
  calculateSavingsGoalProgress,
  calculateSixMonthTrend,
  calculateSubscriptionMetrics,
  normalizeToMonthlyAmount,
  projectRenewalsInRange,
  transactionsToCsv,
  validateSavingsGoalInput,
  validateSubscriptionInput,
  validateTransactionInput,
} from './budgetMath';
import { SavingsGoal, Subscription, Transaction } from '../types/budget';

const sampleTransactions: Transaction[] = [
  {
    id: 'tx-1',
    userId: 'demo',
    type: 'income',
    title: 'Payroll',
    amount: 5000,
    category: 'salary',
    date: '2026-12-01',
  },
  {
    id: 'tx-2',
    userId: 'demo',
    type: 'expense',
    title: 'Rent',
    amount: 1900,
    category: 'housing',
    date: '2026-12-02',
  },
  {
    id: 'tx-3',
    userId: 'demo',
    type: 'expense',
    title: 'Groceries',
    amount: 650,
    category: 'groceries',
    date: '2026-12-05',
  },
  {
    id: 'tx-4',
    userId: 'demo',
    type: 'expense',
    title: 'November Groceries',
    amount: 500,
    category: 'groceries',
    date: '2026-11-18',
  },
];

const sampleSubscriptions: Subscription[] = [
  {
    id: 'sub-1',
    userId: 'demo',
    name: 'Cloud Storage',
    amount: 12,
    billingCycle: 'monthly',
    nextRenewalDate: '2026-12-20',
    category: 'subscriptions',
    status: 'active',
  },
  {
    id: 'sub-2',
    userId: 'demo',
    name: 'Annual Domain',
    amount: 120,
    billingCycle: 'annual',
    nextRenewalDate: '2026-12-22',
    category: 'subscriptions',
    status: 'active',
  },
  {
    id: 'sub-3',
    userId: 'demo',
    name: 'Paused Gym',
    amount: 60,
    billingCycle: 'monthly',
    nextRenewalDate: '2026-12-19',
    category: 'health',
    status: 'paused',
  },
];

test('calculateMonthlySummary computes income, expenses, net cash flow, and savings rate', () => {
  const summary = calculateMonthlySummary(sampleTransactions, '2026-12');
  assert.equal(summary.totalIncome, 5000);
  assert.equal(summary.totalExpenses, 2550);
  assert.equal(summary.netCashFlow, 2450);
  assert.equal(summary.savingsRate, 49);
  assert.equal(summary.transactionCount, 3);
});

test('calculateMonthlySummary handles zero income cleanly without NaN', () => {
  const summary = calculateMonthlySummary(sampleTransactions, '2026-11');
  assert.equal(summary.totalIncome, 0);
  assert.equal(summary.totalExpenses, 500);
  assert.equal(summary.netCashFlow, -500);
  assert.equal(summary.savingsRate, 0);
});

test('calculateCategoryBreakdown detects over, near, and under budget states', () => {
  const breakdown = calculateCategoryBreakdown(sampleTransactions, '2026-12', {
    housing: 2000, // 1900/2000 = 95% -> near
    groceries: 600, // 650/600 = 108.3% -> over
    dining: 300, // 0/300 = 0% -> under
  });
  const housing = breakdown.find((b) => b.category === 'housing');
  const groceries = breakdown.find((b) => b.category === 'groceries');
  const dining = breakdown.find((b) => b.category === 'dining');

  assert.equal(housing?.status, 'near');
  assert.equal(groceries?.status, 'over');
  assert.equal(dining?.status, 'under');
  assert.equal(breakdown[0].category, 'housing'); // sorted by spent desc
});

test('advanceBillingDate clamps end-of-month correctly across short months', () => {
  assert.equal(advanceBillingDate('2026-01-31', 'monthly', 1), '2026-02-28');
  assert.equal(advanceBillingDate('2028-01-31', 'monthly', 1), '2028-02-29'); // leap year
  assert.equal(advanceBillingDate('2026-12-17', 'weekly', 2), '2026-12-31');
  assert.equal(advanceBillingDate('2026-12-17', 'quarterly', 1), '2027-03-17');
});

test('subscription normalization and metrics exclude paused items', () => {
  assert.equal(normalizeToMonthlyAmount(120, 'annual'), 10);
  assert.equal(normalizeToMonthlyAmount(90, 'quarterly'), 30);

  const metrics = calculateSubscriptionMetrics(sampleSubscriptions, '2026-12-17');
  assert.equal(metrics.activeCount, 2);
  assert.equal(metrics.pausedCount, 1);
  assert.equal(metrics.monthlyEquivalent, 22); // 12 + 120/12
  assert.equal(metrics.annualEquivalent, 264); // 144 + 120
  assert.equal(metrics.dueNext7Count, 2); // Dec 20 and Dec 22
  assert.equal(metrics.dueNext7Total, 132); // 12 + 120
});

test('buildRenewalCalendarStrip maps renewals to exact dates and marks today', () => {
  const strip = buildRenewalCalendarStrip(sampleSubscriptions, '2026-12-17', 10, '2026-12-17');
  assert.equal(strip.length, 10);
  assert.equal(strip[0].isToday, true);
  const dec20 = strip.find((d) => d.date === '2026-12-20');
  const dec19 = strip.find((d) => d.date === '2026-12-19');
  assert.equal(dec20?.renewals.length, 1);
  assert.equal(dec20?.totalDue, 12);
  assert.equal(dec19?.renewals.length, 0); // paused subscription excluded
});

test('projectRenewalsInRange projects monthly renewals into future months', () => {
  const janRenewals = projectRenewalsInRange(
    sampleSubscriptions,
    '2027-01-01',
    '2027-01-31',
    '2026-12-17',
  );
  assert.equal(janRenewals.length, 1);
  assert.equal(janRenewals[0].date, '2027-01-20');
  assert.equal(janRenewals[0].subscription.id, 'sub-1');
});

test('calculateSavingsGoalProgress computes completion and required monthly contribution', () => {
  const goal: SavingsGoal = {
    id: 'goal-1',
    userId: 'demo',
    name: 'Emergency Fund',
    targetAmount: 10000,
    currentAmount: 7000,
    targetDate: '2027-06-17', // ~6 months from 2026-12-17
    category: 'emergency',
  };
  const progress = calculateSavingsGoalProgress(goal, '2026-12-17');
  assert.equal(progress.percentExact, 70);
  assert.equal(progress.remaining, 3000);
  assert.equal(progress.monthsRemaining, 6);
  assert.equal(progress.requiredMonthly, 500);
  assert.equal(progress.isCompleted, false);
});

test('calculateSixMonthTrend returns 6 chronologically ordered months', () => {
  const trend = calculateSixMonthTrend(sampleTransactions, '2026-12', 6);
  assert.equal(trend.length, 6);
  assert.equal(trend[0].monthKey, '2026-07');
  assert.equal(trend[5].monthKey, '2026-12');
  assert.equal(trend[5].income, 5000);
});

test('validators reject empty titles, non-positive amounts, and bad dates', () => {
  const badTx = validateTransactionInput({
    type: 'expense',
    title: '   ',
    amount: 0,
    category: 'groceries',
    date: '2026-02-31',
  });
  assert.equal(badTx.valid, false);
  assert.ok(badTx.errors.title);
  assert.ok(badTx.errors.amount);
  assert.ok(badTx.errors.date);

  const goodSub = validateSubscriptionInput({
    name: 'Figma Pro',
    amount: 15,
    billingCycle: 'monthly',
    nextRenewalDate: '2026-12-20',
    category: 'subscriptions',
  });
  assert.equal(goodSub.valid, true);

  const badGoal = validateSavingsGoalInput({
    name: 'Trip',
    targetAmount: -100,
    currentAmount: -5,
    targetDate: 'not-a-date',
  });
  assert.equal(badGoal.valid, false);
  assert.ok(badGoal.errors.targetAmount);
  assert.ok(badGoal.errors.currentAmount);
  assert.ok(badGoal.errors.targetDate);
});

test('transactionsToCsv formats headers and escapes commas safely', () => {
  const csv = transactionsToCsv([
    {
      id: '1',
      userId: 'demo',
      type: 'expense',
      title: 'Coffee, Beans',
      amount: 14.5,
      category: 'dining',
      date: '2026-12-10',
      notes: 'Roaster',
    },
  ]);
  assert.ok(csv.includes('Date,Type,Title,Category,Amount,Notes'));
  assert.ok(csv.includes('"Coffee, Beans"'));
  assert.ok(csv.includes('-14.5'));
});
