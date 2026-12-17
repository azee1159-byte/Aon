import { useState } from 'react';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  ListOrdered,
  LogIn,
  LogOut,
  Menu,
  Plus,
  Target,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewView } from './components/OverviewView';
import { TransactionsView } from './components/TransactionsView';
import { SubscriptionsView } from './components/SubscriptionsView';
import { SavingsGoalsView } from './components/SavingsGoalsView';
import {
  BudgetLimitsModal,
  ContributeModal,
  GoalModal,
  SubscriptionModal,
  TransactionModal,
} from './components/Modals';
import { useBudgetData } from './hooks/useBudgetData';
import { DEMO_MONTH_KEY, DEMO_TODAY_ISO } from './data/seedData';
import { NavView, SavingsGoal, Subscription, Transaction } from './types/budget';
import { formatMonthLabel, shiftMonthKey } from './utils/budgetMath';

const NAV_ITEMS: { id: NavView; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', icon: ListOrdered },
  { id: 'subscriptions', label: 'Subscriptions', icon: CalendarClock },
  { id: 'goals', label: 'Savings Goals', icon: Target },
];

const VIEW_TITLES: Record<NavView, string> = {
  overview: 'Overview',
  transactions: 'Transactions',
  subscriptions: 'Subscriptions',
  goals: 'Savings Goals',
};

function ClearledgerApp() {
  const data = useBudgetData();
  const [activeView, setActiveView] = useState<NavView>('overview');
  const [selectedMonth, setSelectedMonth] = useState(DEMO_MONTH_KEY);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [categoryDrilldown, setCategoryDrilldown] = useState<string>('');

  // Modal states
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<Subscription | null>(null);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [contributingGoal, setContributingGoal] = useState<SavingsGoal | null>(null);
  const [limitsModalOpen, setLimitsModalOpen] = useState(false);

  const todayIso = DEMO_TODAY_ISO;
  const defaultEntryDate =
    selectedMonth === DEMO_MONTH_KEY ? todayIso : `${selectedMonth}-15`;

  const handleNavigate = (view: NavView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
    if (view !== 'transactions') {
      setCategoryDrilldown('');
    }
  };

  const handleFilterByCategory = (categoryId: string) => {
    setCategoryDrilldown(categoryId);
    setActiveView('transactions');
  };

  const isCloudWorkspaceEmpty =
    data.isCloudMode &&
    !data.loadingData &&
    data.transactions.length === 0 &&
    data.subscriptions.length === 0 &&
    data.goals.length === 0;

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-900 flex overflow-x-clip">
      {/* Desktop Sidebar (240px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-6 flex items-center border-b border-slate-100">
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              handleNavigate('overview');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Clearledger
          </a>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 text-teal-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-teal-700' : 'text-slate-400'}`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Cloud Sync / Account Area */}
        <div className="p-4 border-t border-slate-100 space-y-3">
          {data.user ? (
            <div className="space-y-2.5">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {data.user.displayName || 'Signed in'}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  Cloud sync · {data.user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={data.signOutUser}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-500 leading-relaxed">
                Saved locally in this browser. Sign in with Google to sync across devices.
              </p>
              <button
                type="button"
                onClick={data.signInWithGoogle}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 text-teal-700" />
                <span>Sign in with Google</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-900/45 flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="w-64 max-w-[82vw] bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-14 px-5 flex items-center justify-between border-b border-slate-100">
              <span className="font-display text-base font-bold text-slate-900">Clearledger</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-slate-500 hover:text-slate-900 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-teal-50 text-teal-900'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${active ? 'text-teal-700' : 'text-slate-400'}`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-100">
              {data.user ? (
                <button
                  type="button"
                  onClick={data.signOutUser}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={data.signInWithGoogle}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-800 border border-slate-200 rounded-lg"
                >
                  <LogIn className="w-3.5 h-3.5 text-teal-700" />
                  <span>Sign in with Google</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Top Bar (3-zone contract: Breadcrumb — Month Switcher — 1 Primary Action) */}
        <header className="sticky top-0 z-20 h-14 sm:h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-8">
          {/* Zone 1: Mobile menu button + Breadcrumb */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm whitespace-nowrap shrink-0">
              <span className="hidden sm:inline text-slate-400">Clearledger</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900">{VIEW_TITLES[activeView]}</h1>
            </div>
          </div>

          {/* Zone 2: Month Stepper */}
          <div className="flex items-center gap-0.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
              aria-label="Previous month"
              className="p-1.5 sm:p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono tabular-nums text-xs sm:text-sm font-medium text-slate-800 min-w-[74px] sm:min-w-[126px] text-center whitespace-nowrap">
              <span className="sm:hidden">{formatMonthLabel(selectedMonth, true)}</span>
              <span className="hidden sm:inline">{formatMonthLabel(selectedMonth, false)}</span>
            </span>
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
              aria-label="Next month"
              className="p-1.5 sm:p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingTx(null);
                setTxModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Log Transaction</span>
              <span className="sm:hidden">Log</span>
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {/* Sync Error Notice */}
          {data.syncError && (
            <div
              role="alert"
              className="mb-5 px-4 py-3 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-3 text-xs text-red-800"
            >
              <span>{data.syncError}</span>
              <button
                type="button"
                onClick={data.clearError}
                className="font-medium underline hover:text-red-950 shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Optional Starter Pack Banner for Brand-New Cloud Accounts */}
          {isCloudWorkspaceEmpty && (
            <div className="mb-6 p-5 bg-white border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Your cloud ledger is ready
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Start fresh by logging your first transaction, or populate a compact sample set to explore charts and renewals.
                </p>
              </div>
              <button
                type="button"
                onClick={data.loadSampleDataToCloud}
                className="px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Load Starter Sample
              </button>
            </div>
          )}

          {/* Loading Skeleton */}
          {data.loadingData ? (
            <div className="space-y-6" aria-busy="true" aria-label="Loading workspace">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse"
                  />
                ))}
              </div>
              <div className="h-56 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {activeView === 'overview' && (
                <OverviewView
                  monthKey={selectedMonth}
                  todayIso={todayIso}
                  transactions={data.transactions}
                  subscriptions={data.subscriptions}
                  goals={data.goals}
                  settings={data.settings}
                  onNavigate={handleNavigate}
                  onFilterTransactionsByCategory={handleFilterByCategory}
                  onEditBudgets={() => setLimitsModalOpen(true)}
                  onRecordSubscriptionPayment={data.recordSubscriptionPayment}
                  onContributeGoal={(goal) => setContributingGoal(goal)}
                  onOpenNewTransaction={() => {
                    setEditingTx(null);
                    setTxModalOpen(true);
                  }}
                />
              )}

              {activeView === 'transactions' && (
                <TransactionsView
                  monthKey={selectedMonth}
                  transactions={data.transactions}
                  currency={data.settings.currency}
                  initialCategoryFilter={categoryDrilldown}
                  onClearInitialCategory={() => setCategoryDrilldown('')}
                  onAddTransaction={() => {
                    setEditingTx(null);
                    setTxModalOpen(true);
                  }}
                  onEditTransaction={(tx) => {
                    setEditingTx(tx);
                    setTxModalOpen(true);
                  }}
                  onDeleteTransaction={data.deleteTransaction}
                />
              )}

              {activeView === 'subscriptions' && (
                <SubscriptionsView
                  subscriptions={data.subscriptions}
                  todayIso={todayIso}
                  currency={data.settings.currency}
                  onAddSubscription={() => {
                    setEditingSub(null);
                    setSubModalOpen(true);
                  }}
                  onEditSubscription={(sub) => {
                    setEditingSub(sub);
                    setSubModalOpen(true);
                  }}
                  onToggleStatus={data.toggleSubscriptionStatus}
                  onDeleteSubscription={data.deleteSubscription}
                  onRecordPayment={data.recordSubscriptionPayment}
                />
              )}

              {activeView === 'goals' && (
                <SavingsGoalsView
                  goals={data.goals}
                  todayIso={todayIso}
                  currency={data.settings.currency}
                  onAddGoal={() => {
                    setEditingGoal(null);
                    setGoalModalOpen(true);
                  }}
                  onEditGoal={(goal) => {
                    setEditingGoal(goal);
                    setGoalModalOpen(true);
                  }}
                  onContributeGoal={(goal) => setContributingGoal(goal)}
                  onDeleteGoal={data.deleteGoal}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      {txModalOpen && (
        <TransactionModal
          initial={editingTx}
          defaultDate={defaultEntryDate}
          currency={data.settings.currency}
          onSave={data.saveTransaction}
          onClose={() => {
            setTxModalOpen(false);
            setEditingTx(null);
          }}
        />
      )}

      {subModalOpen && (
        <SubscriptionModal
          initial={editingSub}
          defaultDate={todayIso}
          currency={data.settings.currency}
          onSave={data.saveSubscription}
          onClose={() => {
            setSubModalOpen(false);
            setEditingSub(null);
          }}
        />
      )}

      {goalModalOpen && (
        <GoalModal
          initial={editingGoal}
          defaultTargetDate="2027-12-31"
          currency={data.settings.currency}
          onSave={data.saveGoal}
          onClose={() => {
            setGoalModalOpen(false);
            setEditingGoal(null);
          }}
        />
      )}

      {contributingGoal && (
        <ContributeModal
          goal={contributingGoal}
          todayIso={todayIso}
          currency={data.settings.currency}
          onContribute={data.contributeToGoal}
          onClose={() => setContributingGoal(null)}
        />
      )}

      {limitsModalOpen && (
        <BudgetLimitsModal
          budgets={data.settings.categoryBudgets}
          currency={data.settings.currency}
          onSaveBudgets={data.updateCategoryBudgets}
          onSaveCurrency={data.updateCurrency}
          onClose={() => setLimitsModalOpen(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ClearledgerApp />
    </ErrorBoundary>
  );
}
