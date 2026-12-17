import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  BillingCycle,
  CategoryId,
  CURRENCY_META,
  CurrencyCode,
  EXPENSE_CATEGORIES,
  ExpenseCategoryId,
  GOAL_CATEGORIES,
  GoalCategoryId,
  INCOME_CATEGORIES,
  SavingsGoal,
  Subscription,
  SubscriptionStatus,
  Transaction,
  TransactionType,
} from '../types/budget';
import {
  formatCurrency,
  validateSavingsGoalInput,
  validateSubscriptionInput,
  validateTransactionInput,
} from '../utils/budgetMath';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

function ModalShell({ title, subtitle, onClose, children }: ModalShellProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-lg overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-4">
          <div>
            <h2 id="modal-title" className="text-base font-semibold text-slate-900">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 text-slate-400 hover:text-slate-800 rounded-md hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Transaction Modal                                                          */
/* -------------------------------------------------------------------------- */

interface TransactionModalProps {
  initial?: Transaction | null;
  defaultDate: string;
  currency: CurrencyCode;
  onSave: (
    data: Omit<Transaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onClose: () => void;
}

export function TransactionModal({
  initial,
  defaultDate,
  currency,
  onSave,
  onClose,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>(initial?.type ?? 'expense');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [category, setCategory] = useState<CategoryId>(
    initial?.category ?? (type === 'income' ? 'salary' : 'groceries'),
  );
  const [date, setDate] = useState(initial?.date ?? defaultDate);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const categoryList = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleTypeSwitch = (nextType: TransactionType) => {
    setType(nextType);
    const nextList = nextType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!nextList.some((c) => c.id === category)) {
      setCategory(nextList[0].id);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateTransactionInput({ type, title, amount, category, date, notes });
    if (!res.valid) {
      setErrors(res.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      await onSave(
        {
          type,
          title: title.trim(),
          amount: Number(amount),
          category,
          date,
          notes: notes.trim() || undefined,
        },
        initial?.id,
      );
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={initial ? 'Edit Transaction' : 'Log Transaction'}
      subtitle="Record an income or expense entry in your monthly ledger."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Segmented Type Control */}
        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1.5">Entry Type</span>
          <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg gap-1">
            <button
              type="button"
              onClick={() => handleTypeSwitch('expense')}
              className={`py-2 text-xs font-medium rounded-md transition-colors ${
                type === 'expense'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Expense
            </button>
            <button
              type="button"
              onClick={() => handleTypeSwitch('income')}
              className={`py-2 text-xs font-medium rounded-md transition-colors ${
                type === 'income'
                  ? 'bg-white text-emerald-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Income
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="tx-title" className="block text-xs font-medium text-slate-700 mb-1">
            Merchant or Description
          </label>
          <input
            id="tx-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={type === 'income' ? 'e.g. Monthly Payroll' : 'e.g. Whole Foods Market'}
            maxLength={100}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-teal-600"
          />
          {errors.title && <p className="text-xs text-red-600 mt-1">{errors.title}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="tx-amount" className="block text-xs font-medium text-slate-700 mb-1">
              Amount ({CURRENCY_META[currency].symbol})
            </label>
            <input
              id="tx-amount"
              type="number"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg text-slate-900 focus:border-teal-600"
            />
            {errors.amount && <p className="text-xs text-red-600 mt-1">{errors.amount}</p>}
          </div>

          <div>
            <label htmlFor="tx-date" className="block text-xs font-medium text-slate-700 mb-1">
              Date
            </label>
            <input
              id="tx-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg text-slate-900 focus:border-teal-600"
            />
            {errors.date && <p className="text-xs text-red-600 mt-1">{errors.date}</p>}
          </div>
        </div>

        <div>
          <label htmlFor="tx-category" className="block text-xs font-medium text-slate-700 mb-1">
            Category
          </label>
          <select
            id="tx-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as CategoryId)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 bg-white focus:border-teal-600"
          >
            {categoryList.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          {errors.category && <p className="text-xs text-red-600 mt-1">{errors.category}</p>}
        </div>

        <div>
          <label htmlFor="tx-notes" className="block text-xs font-medium text-slate-700 mb-1">
            Notes (optional)
          </label>
          <input
            id="tx-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={300}
            placeholder="Add context or receipt reference"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-teal-600"
          />
          {errors.notes && <p className="text-xs text-red-600 mt-1">{errors.notes}</p>}
        </div>

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors"
          >
            {submitting ? 'Saving...' : initial ? 'Save Changes' : 'Save Transaction'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Subscription Modal                                                         */
/* -------------------------------------------------------------------------- */

interface SubscriptionModalProps {
  initial?: Subscription | null;
  defaultDate: string;
  currency: CurrencyCode;
  onSave: (
    data: Omit<Subscription, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onClose: () => void;
}

export function SubscriptionModal({
  initial,
  defaultDate,
  currency,
  onSave,
  onClose,
}: SubscriptionModalProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(
    initial?.billingCycle ?? 'monthly',
  );
  const [nextRenewalDate, setNextRenewalDate] = useState(initial?.nextRenewalDate ?? defaultDate);
  const [category, setCategory] = useState<ExpenseCategoryId>(
    initial?.category ?? 'subscriptions',
  );
  const [status, setStatus] = useState<SubscriptionStatus>(initial?.status ?? 'active');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateSubscriptionInput({
      name,
      amount,
      billingCycle,
      nextRenewalDate,
      category,
      notes,
    });
    if (!res.valid) {
      setErrors(res.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      await onSave(
        {
          name: name.trim(),
          amount: Number(amount),
          billingCycle,
          nextRenewalDate,
          category,
          status,
          notes: notes.trim() || undefined,
        },
        initial?.id,
      );
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={initial ? 'Edit Subscription' : 'Add Recurring Subscription'}
      subtitle="Track billing cadence and highlight renewal dates on the calendar strip."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="sub-name" className="block text-xs font-medium text-slate-700 mb-1">
            Service Name
          </label>
          <input
            id="sub-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Figma Pro, iCloud+, Gym"
            maxLength={80}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-teal-600"
          />
          {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sub-amount" className="block text-xs font-medium text-slate-700 mb-1">
              Charge Amount ({CURRENCY_META[currency].symbol})
            </label>
            <input
              id="sub-amount"
              type="number"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg text-slate-900 focus:border-teal-600"
            />
            {errors.amount && <p className="text-xs text-red-600 mt-1">{errors.amount}</p>}
          </div>

          <div>
            <label htmlFor="sub-cycle" className="block text-xs font-medium text-slate-700 mb-1">
              Billing Cycle
            </label>
            <select
              id="sub-cycle"
              value={billingCycle}
              onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 bg-white focus:border-teal-600"
            >
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="annual">Annual</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sub-date" className="block text-xs font-medium text-slate-700 mb-1">
              Next Renewal Date
            </label>
            <input
              id="sub-date"
              type="date"
              value={nextRenewalDate}
              onChange={(e) => setNextRenewalDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg text-slate-900 focus:border-teal-600"
            />
            {errors.nextRenewalDate && (
              <p className="text-xs text-red-600 mt-1">{errors.nextRenewalDate}</p>
            )}
          </div>

          <div>
            <label htmlFor="sub-category" className="block text-xs font-medium text-slate-700 mb-1">
              Category
            </label>
            <select
              id="sub-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategoryId)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 bg-white focus:border-teal-600"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sub-status" className="block text-xs font-medium text-slate-700 mb-1">
              Status
            </label>
            <select
              id="sub-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as SubscriptionStatus)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 bg-white focus:border-teal-600"
            >
              <option value="active">Active</option>
              <option value="paused">Paused</option>
            </select>
          </div>

          <div>
            <label htmlFor="sub-notes" className="block text-xs font-medium text-slate-700 mb-1">
              Plan Notes (optional)
            </label>
            <input
              id="sub-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={300}
              placeholder="e.g. Family plan, card ending 4242"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-teal-600"
            />
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors"
          >
            {submitting ? 'Saving...' : initial ? 'Save Changes' : 'Add Subscription'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Savings Goal Modal                                                         */
/* -------------------------------------------------------------------------- */

interface GoalModalProps {
  initial?: SavingsGoal | null;
  defaultTargetDate: string;
  currency: CurrencyCode;
  onSave: (
    data: Omit<SavingsGoal, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onClose: () => void;
}

export function GoalModal({
  initial,
  defaultTargetDate,
  currency,
  onSave,
  onClose,
}: GoalModalProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [targetAmount, setTargetAmount] = useState(initial ? String(initial.targetAmount) : '');
  const [currentAmount, setCurrentAmount] = useState(
    initial ? String(initial.currentAmount) : '0',
  );
  const [targetDate, setTargetDate] = useState(initial?.targetDate ?? defaultTargetDate);
  const [category, setCategory] = useState<GoalCategoryId>(initial?.category ?? 'emergency');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateSavingsGoalInput({
      name,
      targetAmount,
      currentAmount,
      targetDate,
      notes,
    });
    if (!res.valid) {
      setErrors(res.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      await onSave(
        {
          name: name.trim(),
          targetAmount: Number(targetAmount),
          currentAmount: Number(currentAmount),
          targetDate,
          category,
          notes: notes.trim() || undefined,
        },
        initial?.id,
      );
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={initial ? 'Edit Savings Goal' : 'New Savings Goal'}
      subtitle="Define a target amount and date to compute your monthly savings pace."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="goal-name" className="block text-xs font-medium text-slate-700 mb-1">
            Goal Name
          </label>
          <input
            id="goal-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Emergency Fund, Summer Travel"
            maxLength={80}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-teal-600"
          />
          {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="goal-target" className="block text-xs font-medium text-slate-700 mb-1">
              Target Amount ({CURRENCY_META[currency].symbol})
            </label>
            <input
              id="goal-target"
              type="number"
              step="0.01"
              min="0"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              placeholder="5000.00"
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg text-slate-900 focus:border-teal-600"
            />
            {errors.targetAmount && (
              <p className="text-xs text-red-600 mt-1">{errors.targetAmount}</p>
            )}
          </div>

          <div>
            <label htmlFor="goal-current" className="block text-xs font-medium text-slate-700 mb-1">
              Saved So Far ({CURRENCY_META[currency].symbol})
            </label>
            <input
              id="goal-current"
              type="number"
              step="0.01"
              min="0"
              value={currentAmount}
              onChange={(e) => setCurrentAmount(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg text-slate-900 focus:border-teal-600"
            />
            {errors.currentAmount && (
              <p className="text-xs text-red-600 mt-1">{errors.currentAmount}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="goal-date" className="block text-xs font-medium text-slate-700 mb-1">
              Target Date
            </label>
            <input
              id="goal-date"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg text-slate-900 focus:border-teal-600"
            />
            {errors.targetDate && <p className="text-xs text-red-600 mt-1">{errors.targetDate}</p>}
          </div>

          <div>
            <label htmlFor="goal-category" className="block text-xs font-medium text-slate-700 mb-1">
              Category
            </label>
            <select
              id="goal-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as GoalCategoryId)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 bg-white focus:border-teal-600"
            >
              {GOAL_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="goal-notes" className="block text-xs font-medium text-slate-700 mb-1">
            Notes (optional)
          </label>
          <input
            id="goal-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={300}
            placeholder="Account or allocation notes"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-teal-600"
          />
        </div>

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors"
          >
            {submitting ? 'Saving...' : initial ? 'Save Goal' : 'Create Goal'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Contribute to Goal Modal                                                   */
/* -------------------------------------------------------------------------- */

interface ContributeModalProps {
  goal: SavingsGoal;
  todayIso: string;
  currency: CurrencyCode;
  onContribute: (
    goal: SavingsGoal,
    amount: number,
    alsoLogExpense: boolean,
    dateIso: string,
  ) => Promise<void>;
  onClose: () => void;
}

export function ContributeModal({
  goal,
  todayIso,
  currency,
  onContribute,
  onClose,
}: ContributeModalProps) {
  const [amount, setAmount] = useState('');
  const [alsoLogExpense, setAlsoLogExpense] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Enter a positive contribution amount.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onContribute(goal, num, alsoLogExpense, todayIso);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={`Contribute to ${goal.name}`}
      subtitle={`Current balance: ${formatCurrency(goal.currentAmount, currency)} of ${formatCurrency(goal.targetAmount, currency)}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="contrib-amount" className="block text-xs font-medium text-slate-700 mb-1">
            Contribution Amount ({CURRENCY_META[currency].symbol})
          </label>
          <input
            id="contrib-amount"
            type="number"
            step="0.01"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="250.00"
            autoFocus
            className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg text-slate-900 focus:border-teal-600"
          />
          {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
        </div>

        <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={alsoLogExpense}
            onChange={(e) => setAlsoLogExpense(e.target.checked)}
            className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
          />
          <span>Also record as a Savings Transfer in this month’s transaction ledger</span>
        </label>

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors"
          >
            {submitting ? 'Adding...' : 'Add Contribution'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Budget Limits & Currency Modal                                             */
/* -------------------------------------------------------------------------- */

interface BudgetLimitsModalProps {
  budgets: Record<ExpenseCategoryId, number>;
  currency: CurrencyCode;
  onSaveBudgets: (budgets: Record<ExpenseCategoryId, number>) => Promise<void>;
  onSaveCurrency: (currency: CurrencyCode) => Promise<void>;
  onClose: () => void;
}

export function BudgetLimitsModal({
  budgets,
  currency,
  onSaveBudgets,
  onSaveCurrency,
  onClose,
}: BudgetLimitsModalProps) {
  const [draft, setDraft] = useState<Record<ExpenseCategoryId, string>>(() => {
    const map = {} as Record<ExpenseCategoryId, string>;
    for (const c of EXPENSE_CATEGORIES) {
      const id = c.id as ExpenseCategoryId;
      map[id] = String(budgets[id] ?? 0);
    }
    return map;
  });
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>(currency);
  const [submitting, setSubmitting] = useState(false);

  const totalPlanned = EXPENSE_CATEGORIES.reduce((sum, c) => {
    const val = Number(draft[c.id as ExpenseCategoryId]);
    return sum + (Number.isFinite(val) && val > 0 ? val : 0);
  }, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const parsed = {} as Record<ExpenseCategoryId, number>;
      for (const c of EXPENSE_CATEGORIES) {
        const id = c.id as ExpenseCategoryId;
        const val = Number(draft[id]);
        parsed[id] = Number.isFinite(val) && val >= 0 ? Math.min(val, 10_000_000) : 0;
      }
      if (selectedCurrency !== currency) {
        await onSaveCurrency(selectedCurrency);
      }
      await onSaveBudgets(parsed);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="Monthly Category Limits"
      subtitle={`Planned monthly ceiling: ${formatCurrency(totalPlanned, selectedCurrency)}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="budget-currency" className="block text-xs font-medium text-slate-700 mb-1">
            Display Currency
          </label>
          <select
            id="budget-currency"
            value={selectedCurrency}
            onChange={(e) => setSelectedCurrency(e.target.value as CurrencyCode)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 bg-white focus:border-teal-600"
          >
            {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((code) => (
              <option key={code} value={code}>
                {CURRENCY_META[code].label}
              </option>
            ))}
          </select>
        </div>

        <div className="max-h-[320px] overflow-y-auto divide-y divide-slate-100 pr-1 border-t border-b border-slate-100">
          {EXPENSE_CATEGORIES.map((c) => {
            const id = c.id as ExpenseCategoryId;
            return (
              <div key={id} className="py-2.5 flex items-center justify-between gap-4">
                <label htmlFor={`limit-${id}`} className="flex items-center gap-2 text-sm text-slate-800">
                  <span
                    className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                    style={{ backgroundColor: c.color }}
                    aria-hidden="true"
                  />
                  <span>{c.label}</span>
                </label>
                <input
                  id={`limit-${id}`}
                  type="number"
                  min="0"
                  step="10"
                  value={draft[id]}
                  onChange={(e) => setDraft((prev) => ({ ...prev, [id]: e.target.value }))}
                  className="w-28 px-2.5 py-1.5 text-sm text-right font-mono tabular-nums border border-slate-200 rounded-lg text-slate-900 focus:border-teal-600"
                />
              </div>
            );
          })}
        </div>

        <div className="pt-1 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors"
          >
            {submitting ? 'Saving...' : 'Save Limits'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
