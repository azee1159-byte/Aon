import { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { CurrencyCode, getGoalCategoryMeta, SavingsGoal } from '../types/budget';
import {
  calculateSavingsGoalProgress,
  formatCurrency,
  formatFullDate,
} from '../utils/budgetMath';

interface SavingsGoalsViewProps {
  goals: SavingsGoal[];
  todayIso: string;
  currency: CurrencyCode;
  onAddGoal: () => void;
  onEditGoal: (goal: SavingsGoal) => void;
  onContributeGoal: (goal: SavingsGoal) => void;
  onDeleteGoal: (id: string) => Promise<void>;
}

export function SavingsGoalsView({
  goals,
  todayIso,
  currency,
  onAddGoal,
  onEditGoal,
  onContributeGoal,
  onDeleteGoal,
}: SavingsGoalsViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const items = useMemo(
    () => goals.map((g) => calculateSavingsGoalProgress(g, todayIso)),
    [goals, todayIso],
  );

  const portfolio = useMemo(() => {
    const totalSaved = goals.reduce((s, g) => s + g.currentAmount, 0);
    const totalTarget = goals.reduce((s, g) => s + g.targetAmount, 0);
    const overallPct = totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 1000) / 10 : 0;
    const totalRequiredMonthly = items.reduce((s, i) => s + i.requiredMonthly, 0);
    const completedCount = items.filter((i) => i.isCompleted).length;
    return { totalSaved, totalTarget, overallPct, totalRequiredMonthly, completedCount };
  }, [goals, items]);

  return (
    <div className="space-y-6">
      {/* Portfolio Summary Strip */}
      <section aria-label="Savings portfolio summary" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Saved</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1.5">
            {formatCurrency(portfolio.totalSaved, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            Across {goals.length} active {goals.length === 1 ? 'target' : 'targets'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Combined Goal Target</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1.5">
            {formatCurrency(portfolio.totalTarget, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-2 font-mono tabular-nums">
            {formatCurrency(Math.max(0, portfolio.totalTarget - portfolio.totalSaved), currency)} remaining
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Overall Completion</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-teal-800 mt-1.5">
            {portfolio.overallPct}%
          </p>
          <p className="text-xs text-slate-500 mt-2 tabular-nums">
            {portfolio.completedCount} of {goals.length} completed
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Required Monthly Pace</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-1.5">
            {formatCurrency(portfolio.totalRequiredMonthly, currency)}
            <span className="text-xs font-normal text-slate-500">/mo</span>
          </p>
          <p className="text-xs text-slate-500 mt-2">To meet every goal on schedule</p>
        </div>
      </section>

      {/* Header Action Row */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Active Savings Targets</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Log contributions directly and monitor your monthly savings pace.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddGoal}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Savings Goal</span>
        </button>
      </div>

      {/* Goals Grid */}
      {items.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-xl py-16 px-6 text-center space-y-3">
          <p className="text-sm font-medium text-slate-800">No savings goals created yet</p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Set up an emergency fund, travel budget, or milestone reserve to track progress automatically.
          </p>
          <button
            type="button"
            onClick={onAddGoal}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
          >
            Create First Goal
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {items.map(
            ({
              goal,
              percentExact,
              percentCapped,
              remaining,
              monthsRemaining,
              requiredMonthly,
              isCompleted,
            }) => {
              const cat = getGoalCategoryMeta(goal.category);
              const isConfirming = confirmDeleteId === goal.id;

              return (
                <article
                  key={goal.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-slate-900 truncate">
                          {goal.name}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          <span>{cat.label}</span>
                          <span aria-hidden="true"> · </span>
                          <span>Target {formatFullDate(goal.targetDate)}</span>
                          {isCompleted && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="text-emerald-700 font-medium">Completed</span>
                            </>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteGoal(goal.id);
                                setConfirmDeleteId(null);
                              }}
                              aria-label={`Confirm delete ${goal.name}`}
                              className="px-2 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded transition-colors"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              aria-label={`Cancel delete ${goal.name}`}
                              className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onEditGoal(goal)}
                              aria-label={`Edit ${goal.name}`}
                              className="p-1.5 text-slate-400 hover:text-slate-800 rounded-md hover:bg-slate-100 transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(goal.id)}
                              aria-label={`Delete ${goal.name}`}
                              className="p-1.5 text-slate-400 hover:text-red-700 rounded-md hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Progress Figures & Bar */}
                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="font-mono tabular-nums">
                          <span className="text-xl font-semibold text-slate-900">
                            {formatCurrency(goal.currentAmount, currency)}
                          </span>
                          <span className="text-xs text-slate-500">
                            {' '}
                            of {formatCurrency(goal.targetAmount, currency)}
                          </span>
                        </div>
                        <span
                          className={`font-mono tabular-nums text-sm font-semibold ${
                            isCompleted ? 'text-emerald-700' : 'text-teal-800'
                          }`}
                        >
                          {percentExact}%
                        </span>
                      </div>

                      <div
                        className="h-2 w-full bg-slate-100 rounded-full overflow-hidden"
                        role="progressbar"
                        aria-valuenow={Math.round(percentCapped)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${goal.name} progress`}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-200"
                          style={{
                            width: `${percentCapped}%`,
                            backgroundColor: isCompleted ? '#16A34A' : cat.color,
                          }}
                        />
                      </div>
                    </div>

                    {goal.notes && (
                      <p className="text-xs text-slate-500 leading-relaxed">{goal.notes}</p>
                    )}
                  </div>

                  {/* Footer Pace & Contribute Action */}
                  <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      {isCompleted ? (
                        <span className="text-emerald-700 font-sans font-medium">
                          Goal funded in full
                        </span>
                      ) : (
                        <>
                          <span>{formatCurrency(remaining, currency)} left</span>
                          <span aria-hidden="true"> · </span>
                          <span>
                            {monthsRemaining > 0
                              ? `${formatCurrency(requiredMonthly, currency)}/mo (${monthsRemaining} mo)`
                              : 'Target date passed'}
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onContributeGoal(goal)}
                      aria-label={`Contribute to ${goal.name}`}
                      className="px-3.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      + Contribute
                    </button>
                  </div>
                </article>
              );
            },
          )}
        </div>
      )}
    </div>
  );
}
