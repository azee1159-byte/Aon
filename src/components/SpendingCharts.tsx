import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SlidersHorizontal } from 'lucide-react';
import { CurrencyCode } from '../types/budget';
import {
  CategoryBreakdownItem,
  formatCurrency,
  MonthlyTrendPoint,
} from '../utils/budgetMath';

interface SpendingChartsProps {
  breakdown: CategoryBreakdownItem[];
  totalExpenses: number;
  trend: MonthlyTrendPoint[];
  currency: CurrencyCode;
  monthLabel: string;
  onEditBudgets: () => void;
  onSelectCategory?: (categoryId: string) => void;
}

export function SpendingCharts({
  breakdown,
  totalExpenses,
  trend,
  currency,
  monthLabel,
  onEditBudgets,
  onSelectCategory,
}: SpendingChartsProps) {
  const donutData = breakdown.filter((b) => b.spent > 0);
  const topCategories = breakdown.slice(0, 7);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
      {/* Left: Expense Breakdown by Category */}
      <section
        aria-label="Spending breakdown by category"
        className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col"
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Spending by Category</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {monthLabel} actual spend against monthly limits
            </p>
          </div>
          <button
            type="button"
            onClick={onEditBudgets}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Edit Limits</span>
          </button>
        </div>

        {donutData.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No expenses logged for {monthLabel}</p>
            <p className="text-xs text-slate-500 mt-1 max-w-xs">
              Log an expense transaction to visualize your category breakdown and budget utilization.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center pt-5 flex-1">
            {/* Donut Chart */}
            <div className="md:col-span-5 relative h-[220px] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutData}
                    dataKey="spent"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={64}
                    outerRadius={92}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {donutData.map((entry) => (
                      <Cell key={entry.category} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: unknown) => [formatCurrency(Number(value), currency), 'Spent']}
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                      padding: '8px 12px',
                    }}
                    itemStyle={{ color: '#F8FAFC', fontFamily: 'IBM Plex Mono, monospace' }}
                  />
                </PieChart>
              </ResponsiveContainer>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                <span className="text-[11px] font-medium text-slate-500">Total Spent</span>
                <span className="font-mono tabular-nums text-lg font-semibold text-slate-900 mt-0.5">
                  {formatCurrency(totalExpenses, currency, totalExpenses >= 100000)}
                </span>
              </div>
            </div>

            {/* Aligned Breakdown Table */}
            <div className="md:col-span-7 space-y-3 min-w-0">
              {topCategories.map((item) => {
                const barWidth =
                  item.budget > 0
                    ? Math.min(100, item.utilizationPercent)
                    : Math.min(100, item.sharePercent);

                const statusText =
                  item.status === 'over'
                    ? 'Over limit'
                    : item.status === 'near'
                      ? 'Near limit'
                      : item.status === 'under'
                        ? 'On track'
                        : 'No limit';

                const statusColor =
                  item.status === 'over'
                    ? 'text-red-700'
                    : item.status === 'near'
                      ? 'text-amber-700'
                      : 'text-slate-500';

                const barColor =
                  item.status === 'over'
                    ? '#DC2626'
                    : item.status === 'near'
                      ? '#D97706'
                      : item.color;

                return (
                  <div key={item.category} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                          style={{ backgroundColor: item.color }}
                          aria-hidden="true"
                        />
                        {onSelectCategory ? (
                          <button
                            type="button"
                            onClick={() => onSelectCategory(item.category)}
                            className="font-medium text-slate-800 hover:text-teal-700 truncate text-left transition-colors"
                          >
                            {item.label}
                          </button>
                        ) : (
                          <span className="font-medium text-slate-800 truncate">{item.label}</span>
                        )}
                        <span className={`shrink-0 ${statusColor}`}>
                          <span aria-hidden="true">· </span>
                          {statusText}
                        </span>
                      </div>

                      <div className="font-mono tabular-nums text-right shrink-0">
                        <span className="font-semibold text-slate-900">
                          {formatCurrency(item.spent, currency)}
                        </span>
                        {item.budget > 0 && (
                          <span className="text-slate-400">
                            {' '}
                            / {formatCurrency(item.budget, currency)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${barWidth}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Right: 6-Month Cash Flow Bar Chart */}
      <section
        aria-label="Six month income and expense trend"
        className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col"
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">6-Month Cash Flow</h2>
            <p className="text-xs text-slate-500 mt-0.5">Income versus total monthly expenses</p>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-600 shrink-0 pt-0.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-teal-700" aria-hidden="true" />
              Income
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-slate-300" aria-hidden="true" />
              Expenses
            </span>
          </div>
        </div>

        <div className="pt-5 flex-1 min-h-[230px]">
          <ResponsiveContainer width="100%" height={235}>
            <BarChart data={trend} barGap={4} margin={{ top: 6, right: 4, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#64748B', fontSize: 12 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                tickFormatter={(val: number) =>
                  val === 0
                    ? new Intl.NumberFormat(undefined, {
                        style: 'currency',
                        currency,
                        maximumFractionDigits: 0,
                      }).format(0)
                    : formatCurrency(val, currency, true)
                }
              />
              <Tooltip
                cursor={{ fill: '#F8FAFC' }}
                formatter={(value: unknown, name: unknown) => [
                  formatCurrency(Number(value), currency),
                  name === 'income' ? 'Income' : 'Expenses',
                ]}
                contentStyle={{
                  backgroundColor: '#0F172A',
                  border: 'none',
                  borderRadius: '8px',
                  color: '#F8FAFC',
                  fontSize: '12px',
                  padding: '8px 12px',
                }}
                labelStyle={{ color: '#94A3B8', marginBottom: '4px' }}
                itemStyle={{ color: '#F8FAFC', fontFamily: 'IBM Plex Mono, monospace' }}
              />
              <Bar dataKey="income" name="income" fill="#0F766E" radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Bar dataKey="expenses" name="expenses" fill="#CBD5E1" radius={[4, 4, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Trailing 6-month average footer */}
        <div className="pt-3 mt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>6-month avg net savings</span>
          <span className="font-mono tabular-nums font-semibold text-slate-900">
            {formatCurrency(
              trend.reduce((s, p) => s + p.net, 0) / Math.max(trend.length, 1),
              currency,
            )}
            /mo
          </span>
        </div>
      </section>
    </div>
  );
}
