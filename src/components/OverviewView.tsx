import { useMemo } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import {
  CurrencyCode,
  getCategoryMeta,
  NavView,
  SavingsGoal,
  Subscription,
  Transaction,
  UserBudgetSettings,
} from '../types/budget';
import {
  calculateCategoryBreakdown,
  calculateMonthlySummary,
  calculateSavingsGoalProgress,
  calculateSixMonthTrend,
  calculateSubscriptionMetrics,
  formatCurrency,
  formatMonthLabel,
  formatShortDate,
  getMonthKey,
} from '../utils/budgetMath';
import { RenewalCalendarStrip } from './RenewalCalendarStrip';
import { SpendingCharts } from './SpendingCharts';

interface OverviewViewProps {
  monthKey: string;
  todayIso: string;
  transactions: Transaction[];
  subscriptions: Subscription[];
  goals: SavingsGoal[];
  settings: UserBudgetSettings;
  onNavigate: (view: NavView) => void;
  onFilterTransactionsByCategory: (categoryId: string) => void;
  onEditBudgets: () => void;
  onRecordSubscriptionPayment: (sub: Subscription, paymentDate: string) => Promise<void>;
  onContributeGoal: (goal: SavingsGoal) => void;
  onOpenNewTransaction: () => void;
}

export function OverviewView({
  monthKey,
  todayIso,
  transactions,
  subscriptions,
  goals,
  settings,
  onNavigate,
  onFilterTransactionsByCategory,
  onEditBudgets,
  onRecordSubscriptionPayment,
  onContributeGoal,
  onOpenNewTransaction,
}: OverviewViewProps) {
  const currency: CurrencyCode = settings.currency;
  const monthLabel = formatMonthLabel(monthKey);

  const summary = useMemo(
    () => calculateMonthlySummary(transactions, monthKey),
    [transactions, monthKey],
  );

  const breakdown = useMemo(
    () => calculateCategoryBreakdown(transactions, monthKey, settings.categoryBudgets),
    [transactions, monthKey, settings.categoryBudgets],
  );

  const trend = useMemo(
    () => calculateSixMonthTrend(transactions, monthKey, 6),
    [transactions, monthKey],
  );

  const subMetrics = useMemo(
    () => calculateSubscriptionMetrics(subscriptions, todayIso),
    [subscriptions, todayIso],
  );

  const recentMonthTx = useMemo(
    () =>
      transactions
        .filter((tx) => getMonthKey(tx.date) === monthKey)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 6),
    [transactions, monthKey],
  );

  const goalProgressList = useMemo(
    () => goals.map((g) => calculateSavingsGoalProgress(g, todayIso)),
    [goals, todayIso],
  );

  const overBudgetCount = breakdown.filter((b) => b.status === 'over').length;

  return (
    <div className="space-y-6">
      {/* 4-Column Executive KPI Strip */}
      <section aria-label="Monthly budget summary" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Monthly Income</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1.5">
            {formatCurrency(summary.totalIncome, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            {monthLabel}
            <span aria-hidden="true"> · </span>
            <span className="text-emerald-700 font-medium">Inflow</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Monthly Expenses</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1.5">
            {formatCurrency(summary.totalExpenses, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            {summary.transactionCount} entries
            {overBudgetCount > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-red-700 font-medium">
                  {overBudgetCount} {overBudgetCount === 1 ? 'category' : 'categories'} over limit
                </span>
              </>
            )}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Net Cash Flow</p>
          <p
            className={`font-mono tabular-nums text-2xl font-semibold mt-1.5 ${
              summary.netCashFlow >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {summary.netCashFlow >= 0 ? '+' : ''}
            {formatCurrency(summary.netCashFlow, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            {summary.totalIncome > 0
              ? `${summary.savingsRate}% net savings rate`
              : 'Log income to compute rate'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Recurring Subscriptions</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1.5">
            {formatCurrency(subMetrics.monthlyEquivalent, currency)}
            <span className="text-xs font-normal text-slate-500">/mo</span>
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            {subMetrics.activeCount} active
            <span aria-hidden="true"> · </span>
            {subMetrics.dueNext7Count} due next 7d
          </p>
        </div>
      </section>

      {/* Interactive Upcoming Renewal Calendar Strip */}
      <RenewalCalendarStrip
        subscriptions={subscriptions}
        todayIso={todayIso}
        currency={currency}
        onRecordPayment={onRecordSubscriptionPayment}
      />

      {/* Spending Breakdown & 6-Month Cash Flow Charts */}
      <SpendingCharts
        breakdown={breakdown}
        totalExpenses={summary.totalExpenses}
        trend={trend}
        currency={currency}
        monthLabel={monthLabel}
        onEditBudgets={onEditBudgets}
        onSelectCategory={onFilterTransactionsByCategory}
      />

      {/* Lower Split: Recent Transactions & Savings Goals Snapshot */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Recent Transactions */}
        <section
          aria-label="Recent monthly transactions"
          className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col"
        >
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Recent Transactions</h2>
              <p className="text-xs text-slate-500 mt-0.5">Latest entries in {monthLabel}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-900 transition-colors whitespace-nowrap shrink-0"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentMonthTx.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-600">No transactions recorded for {monthLabel}.</p>
              <button
                type="button"
                onClick={onOpenNewTransaction}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log First Entry</span>
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 mt-1">
              {recentMonthTx.map((tx) => {
                const cat = getCategoryMeta(tx.category);
                return (
                  <li
                    key={tx.id}
                    className="py-2.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{tx.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {cat.label}
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">{formatShortDate(tx.date)}</span>
                      </p>
                    </div>
                    <span
                      className={`font-mono tabular-nums text-sm font-semibold shrink-0 ${
                        tx.type === 'income' ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatCurrency(tx.amount, currency)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Savings Goals Snapshot */}
        <section
          aria-label="Savings goals snapshot"
          className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col"
        >
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Savings Goals</h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {formatCurrency(
                  goals.reduce((s, g) => s + g.currentAmount, 0),
                  currency,
                )}{' '}
                saved across {goals.length} {goals.length === 1 ? 'goal' : 'goals'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('goals')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-900 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Manage</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {goalProgressList.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-600">No savings targets configured yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors"
              >
                Create a Goal
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 mt-1">
              {goalProgressList.slice(0, 4).map(({ goal, percentExact, percentCapped, requiredMonthly, isCompleted }) => (
                <div key={goal.id} className="py-3 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{goal.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                        {formatCurrency(goal.currentAmount, currency)} /{' '}
                        {formatCurrency(goal.targetAmount, currency)}
                        <span aria-hidden="true"> · </span>
                        {isCompleted
                          ? 'Target reached'
                          : `${formatCurrency(requiredMonthly, currency)}/mo pace`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onContributeGoal(goal)}
                      aria-label={`Contribute to ${goal.name}`}
                      className="px-2.5 py-1 text-xs font-medium text-teal-800 border border-teal-200 hover:bg-teal-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      + Add
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="h-1.5 flex-1 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          isCompleted ? 'bg-emerald-600' : 'bg-teal-700'
                        }`}
                        style={{ width: `${percentCapped}%` }}
                      />
                    </div>
                    <span className="font-mono tabular-nums text-xs font-medium text-slate-600 w-11 text-right">
                      {percentExact}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
