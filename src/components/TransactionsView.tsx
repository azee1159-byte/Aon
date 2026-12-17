import { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  ALL_CATEGORIES,
  CurrencyCode,
  getCategoryMeta,
  Transaction,
} from '../types/budget';
import {
  formatCurrency,
  formatFullDate,
  formatMonthLabel,
  getMonthKey,
  transactionsToCsv,
} from '../utils/budgetMath';

interface TransactionsViewProps {
  monthKey: string;
  transactions: Transaction[];
  currency: CurrencyCode;
  initialCategoryFilter: string;
  onClearInitialCategory: () => void;
  onAddTransaction: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => Promise<void>;
}

export function TransactionsView({
  monthKey,
  transactions,
  currency,
  initialCategoryFilter,
  onClearInitialCategory,
  onAddTransaction,
  onEditTransaction,
  onDeleteTransaction,
}: TransactionsViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>(initialCategoryFilter || 'all');
  const [scope, setScope] = useState<'month' | 'all'>('month');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Sync external category drill-down if selected from Overview chart
  const activeCategory = initialCategoryFilter || categoryFilter;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (scope === 'month' && getMonthKey(tx.date) !== monthKey) return false;
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (activeCategory !== 'all' && tx.category !== activeCategory) return false;
        if (q) {
          const catLabel = getCategoryMeta(tx.category).label.toLowerCase();
          const hit =
            tx.title.toLowerCase().includes(q) ||
            catLabel.includes(q) ||
            (tx.notes ?? '').toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, scope, monthKey, typeFilter, activeCategory, search]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') income += tx.amount;
      else expense += tx.amount;
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

  const handleCategoryChange = (val: string) => {
    if (initialCategoryFilter) onClearInitialCategory();
    setCategoryFilter(val);
  };

  const handleExportCsv = () => {
    const csv = transactionsToCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clearledger-${scope === 'month' ? monthKey : 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Segmented Type Filter */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
              role="group"
              aria-label="Filter by transaction type"
            >
              {(['all', 'expense', 'income'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    typeFilter === t
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t === 'all' ? 'All' : t === 'expense' ? 'Expenses' : 'Income'}
                </button>
              ))}
            </div>

            <div
              className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
              role="group"
              aria-label="Filter by date range"
            >
              <button
                type="button"
                onClick={() => setScope('month')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  scope === 'month'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {formatMonthLabel(monthKey, true)}
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  scope === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Months
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onAddTransaction}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Transaction</span>
            </button>
          </div>
        </div>

        {/* Search & Category Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="tx-search" className="sr-only">
              Search transactions
            </label>
            <input
              id="tx-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search merchant, category, or notes..."
              className="w-full pl-9 pr-8 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-teal-600"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="sm:w-56">
            <label htmlFor="tx-category-filter" className="sr-only">
              Filter by category
            </label>
            <select
              id="tx-category-filter"
              value={activeCategory}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-800 focus:border-teal-600"
            >
              <option value="all">All Categories</option>
              {ALL_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Filtered Summary Inline Readout */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pt-1 text-xs text-slate-500 border-t border-slate-100">
          <span className="tabular-nums">
            Showing <strong className="text-slate-800 font-semibold">{filtered.length}</strong>{' '}
            {filtered.length === 1 ? 'entry' : 'entries'}
          </span>
          <span className="font-mono tabular-nums">
            Income:{' '}
            <strong className="text-emerald-700 font-medium">
              +{formatCurrency(totals.income, currency)}
            </strong>
          </span>
          <span className="font-mono tabular-nums">
            Expenses:{' '}
            <strong className="text-slate-900 font-medium">
              -{formatCurrency(totals.expense, currency)}
            </strong>
          </span>
          <span className="font-mono tabular-nums">
            Net:{' '}
            <strong className={totals.net >= 0 ? 'text-emerald-700' : 'text-red-700'}>
              {totals.net >= 0 ? '+' : ''}
              {formatCurrency(totals.net, currency)}
            </strong>
          </span>
        </div>
      </section>

      {/* High-Density Ledger Table */}
      <section
        aria-label="Transactions ledger"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        {filtered.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800">No matching transactions</p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Adjust your filters or log a new income or expense entry to see it tracked here.
            </p>
            <div className="pt-1 flex items-center justify-center gap-2">
              {(search || typeFilter !== 'all' || activeCategory !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setTypeFilter('all');
                    handleCategoryChange('all');
                  }}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={onAddTransaction}
                className="px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
              >
                Log First Entry
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-3">Date</th>
                  <th className="py-3 px-3">Description</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 pl-3 pr-5 text-right w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((tx) => {
                  const cat = getCategoryMeta(tx.category);
                  const isConfirming = confirmDeleteId === tx.id;
                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 pl-5 pr-3 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                        {formatFullDate(tx.date)}
                      </td>
                      <td className="py-3 px-3 min-w-[200px]">
                        <p className="font-medium text-slate-900">{tx.title}</p>
                        {tx.notes && (
                          <p className="text-xs text-slate-500 truncate max-w-md mt-0.5">
                            {tx.notes}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {cat.label}
                        <span aria-hidden="true"> · </span>
                        <span className={tx.type === 'income' ? 'text-emerald-700' : 'text-slate-500'}>
                          {tx.type === 'income' ? 'Income' : 'Expense'}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                          tx.type === 'income' ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatCurrency(tx.amount, currency)}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteTransaction(tx.id);
                                setConfirmDeleteId(null);
                              }}
                              aria-label={`Confirm delete ${tx.title}`}
                              className="px-2 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded transition-colors"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              aria-label={`Cancel delete ${tx.title}`}
                              className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditTransaction(tx)}
                              aria-label={`Edit ${tx.title}`}
                              className="p-1.5 text-slate-400 hover:text-slate-800 rounded-md hover:bg-slate-100 transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(tx.id)}
                              aria-label={`Delete ${tx.title}`}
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
