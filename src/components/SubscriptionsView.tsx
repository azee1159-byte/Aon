import { useMemo, useState } from 'react';
import { Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { CurrencyCode, getCategoryMeta, Subscription } from '../types/budget';
import {
  calculateSubscriptionMetrics,
  diffDaysUtc,
  formatCurrency,
  formatFullDate,
  normalizeToMonthlyAmount,
} from '../utils/budgetMath';
import { RenewalCalendarStrip } from './RenewalCalendarStrip';

interface SubscriptionsViewProps {
  subscriptions: Subscription[];
  todayIso: string;
  currency: CurrencyCode;
  onAddSubscription: () => void;
  onEditSubscription: (sub: Subscription) => void;
  onToggleStatus: (sub: Subscription) => Promise<void>;
  onDeleteSubscription: (id: string) => Promise<void>;
  onRecordPayment: (sub: Subscription, paymentDate: string) => Promise<void>;
}

const CYCLE_LABELS: Record<Subscription['billingCycle'], string> = {
  weekly: 'Weekly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  annual: 'Annual',
};

export function SubscriptionsView({
  subscriptions,
  todayIso,
  currency,
  onAddSubscription,
  onEditSubscription,
  onToggleStatus,
  onDeleteSubscription,
  onRecordPayment,
}: SubscriptionsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const metrics = useMemo(
    () => calculateSubscriptionMetrics(subscriptions, todayIso),
    [subscriptions, todayIso],
  );

  const filtered = useMemo(() => {
    return subscriptions
      .filter((s) => (statusFilter === 'all' ? true : s.status === statusFilter))
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
        return a.nextRenewalDate.localeCompare(b.nextRenewalDate);
      });
  }, [subscriptions, statusFilter]);

  return (
    <div className="space-y-6">
      {/* 4-Column Summary Strip */}
      <section aria-label="Subscription cost metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Monthly Equivalent</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1.5">
            {formatCurrency(metrics.monthlyEquivalent, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-2">Normalized across all active cycles</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Annualized Commitment</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1.5">
            {formatCurrency(metrics.annualEquivalent, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-2">Projected 12-month recurring spend</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Active Subscriptions</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1.5">
            {metrics.activeCount}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            {metrics.pausedCount} paused
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Due Next 7 Days</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1.5">
            {formatCurrency(metrics.dueNext7Total, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            {metrics.dueNext7Count} upcoming {metrics.dueNext7Count === 1 ? 'charge' : 'charges'}
          </p>
        </div>
      </section>

      {/* Renewal Calendar Strip */}
      <RenewalCalendarStrip
        subscriptions={subscriptions}
        todayIso={todayIso}
        currency={currency}
        onRecordPayment={onRecordPayment}
        onSelectSubscription={onEditSubscription}
      />

      {/* All Recurring Plans Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-slate-900">Recurring Plans</h2>
            <div
              className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
              role="group"
              aria-label="Filter subscriptions by status"
            >
              {(['all', 'active', 'paused'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'all' ? 'All' : st === 'active' ? 'Active' : 'Paused'}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onAddSubscription}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Subscription</span>
          </button>
        </div>

        {filtered.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800">No recurring subscriptions listed</p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Add your software, streaming, utility, or membership renewals to see upcoming dates on the calendar strip.
            </p>
            <button
              type="button"
              onClick={onAddSubscription}
              className="px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
            >
              Add First Subscription
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-3">Service</th>
                  <th className="py-3 px-3">Cadence &amp; Status</th>
                  <th className="py-3 px-3">Next Renewal</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 px-3 text-right">Monthly Eq.</th>
                  <th className="py-3 pl-3 pr-5 text-right w-36">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((sub) => {
                  const cat = getCategoryMeta(sub.category);
                  const daysAway = diffDaysUtc(todayIso, sub.nextRenewalDate);
                  const monthlyEq = normalizeToMonthlyAmount(sub.amount, sub.billingCycle);
                  const isConfirming = confirmDeleteId === sub.id;

                  return (
                    <tr
                      key={sub.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        sub.status === 'paused' ? 'opacity-65' : ''
                      }`}
                    >
                      <td className="py-3 pl-5 pr-3 min-w-[190px]">
                        <p className="font-medium text-slate-900">{sub.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {cat.label}
                          {sub.notes ? (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{sub.notes}</span>
                            </>
                          ) : null}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-xs whitespace-nowrap">
                        <span className="text-slate-700">{CYCLE_LABELS[sub.billingCycle]}</span>
                        <span className="text-slate-400" aria-hidden="true">
                          {' '}
                          ·{' '}
                        </span>
                        <span
                          className={
                            sub.status === 'active'
                              ? 'text-emerald-700 font-medium'
                              : 'text-slate-500 font-medium'
                          }
                        >
                          {sub.status === 'active' ? 'Active' : 'Paused'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs whitespace-nowrap">
                        <span className="font-mono tabular-nums text-slate-800">
                          {formatFullDate(sub.nextRenewalDate)}
                        </span>
                        {sub.status === 'active' && (
                          <span
                            className={`ml-2 ${
                              daysAway >= 0 && daysAway <= 3
                                ? 'text-amber-700 font-medium'
                                : 'text-slate-400'
                            }`}
                          >
                            {daysAway === 0
                              ? '(Today)'
                              : daysAway === 1
                                ? '(Tomorrow)'
                                : daysAway > 1
                                  ? `(in ${daysAway}d)`
                                  : `(${Math.abs(daysAway)}d overdue)`}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatCurrency(sub.amount, currency)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                        {formatCurrency(monthlyEq, currency)}/mo
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteSubscription(sub.id);
                                setConfirmDeleteId(null);
                              }}
                              aria-label={`Confirm delete ${sub.name}`}
                              className="px-2 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded transition-colors"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              aria-label={`Cancel delete ${sub.name}`}
                              className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onToggleStatus(sub)}
                              aria-label={
                                sub.status === 'active'
                                  ? `Pause ${sub.name}`
                                  : `Resume ${sub.name}`
                              }
                              title={sub.status === 'active' ? 'Pause subscription' : 'Resume subscription'}
                              className="p-1.5 text-slate-400 hover:text-slate-800 rounded-md hover:bg-slate-100 transition-colors"
                            >
                              {sub.status === 'active' ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditSubscription(sub)}
                              aria-label={`Edit ${sub.name}`}
                              className="p-1.5 text-slate-400 hover:text-slate-800 rounded-md hover:bg-slate-100 transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(sub.id)}
                              aria-label={`Delete ${sub.name}`}
                              className="p-1.5 text-slate-400 hover:text-red-700 rounded-md hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
