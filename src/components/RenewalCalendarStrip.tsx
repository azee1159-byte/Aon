import { useMemo, useState } from 'react';
import { Calendar, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { CurrencyCode, getCategoryMeta, Subscription } from '../types/budget';
import {
  addDaysIso,
  buildRenewalCalendarStrip,
  formatCurrency,
  formatShortDate,
} from '../utils/budgetMath';

interface RenewalCalendarStripProps {
  subscriptions: Subscription[];
  todayIso: string;
  currency: CurrencyCode;
  onRecordPayment: (sub: Subscription, paymentDate: string) => Promise<void>;
  onSelectSubscription?: (sub: Subscription) => void;
  daysToShow?: number;
}

const CYCLE_LABELS: Record<Subscription['billingCycle'], string> = {
  weekly: 'Weekly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  annual: 'Annual',
};

export function RenewalCalendarStrip({
  subscriptions,
  todayIso,
  currency,
  onRecordPayment,
  onSelectSubscription,
  daysToShow = 14,
}: RenewalCalendarStripProps) {
  const [windowStartIso, setWindowStartIso] = useState(todayIso);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [justRecordedKey, setJustRecordedKey] = useState<string | null>(null);

  const stripDays = useMemo(
    () => buildRenewalCalendarStrip(subscriptions, windowStartIso, daysToShow, todayIso),
    [subscriptions, windowStartIso, daysToShow, todayIso],
  );

  const allWindowRenewals = useMemo(
    () => stripDays.flatMap((d) => d.renewals),
    [stripDays],
  );

  const visibleRenewals = useMemo(() => {
    if (!selectedDate) return allWindowRenewals;
    return stripDays.find((d) => d.date === selectedDate)?.renewals ?? [];
  }, [allWindowRenewals, selectedDate, stripDays]);

  const windowTotal = useMemo(
    () => allWindowRenewals.reduce((sum, item) => sum + item.subscription.amount, 0),
    [allWindowRenewals],
  );

  const rangeLabel =
    stripDays.length > 0
      ? `${formatShortDate(stripDays[0].date)} – ${formatShortDate(stripDays[stripDays.length - 1].date)}`
      : '';

  const handleShift = (delta: number) => {
    setWindowStartIso((prev) => addDaysIso(prev, delta));
    setSelectedDate(null);
  };

  const handleJumpToday = () => {
    setWindowStartIso(todayIso);
    setSelectedDate(null);
  };

  const handleLogPayment = async (sub: Subscription, date: string) => {
    const key = `${sub.id}-${date}`;
    setRecordingId(key);
    try {
      await onRecordPayment(sub, date);
      setJustRecordedKey(key);
      window.setTimeout(() => {
        setJustRecordedKey((curr) => (curr === key ? null : curr));
      }, 2200);
    } finally {
      setRecordingId(null);
    }
  };

  return (
    <section
      aria-label="Upcoming subscription renewals calendar"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Upcoming Renewal Calendar</h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {rangeLabel}
            <span aria-hidden="true"> · </span>
            {allWindowRenewals.length} {allWindowRenewals.length === 1 ? 'renewal' : 'renewals'}
            <span aria-hidden="true"> · </span>
            {formatCurrency(windowTotal, currency)} scheduled
          </p>
        </div>

        <div className="flex items-center gap-2">
          {selectedDate && (
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Show all ({allWindowRenewals.length})
            </button>
          )}
          {windowStartIso !== todayIso && (
            <button
              type="button"
              onClick={handleJumpToday}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Today
            </button>
          )}
          <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => handleShift(-7)}
              aria-label="Previous 7 days"
              className="p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleShift(7)}
              aria-label="Next 7 days"
              className="p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 border-l border-slate-200 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Horizontal 14-day Calendar Strip */}
      <div
        className="grid grid-cols-7 lg:grid-cols-14 gap-1 sm:gap-1.5 pt-4 pb-5"
        role="listbox"
        aria-label="Renewal dates"
      >
        {stripDays.map((day) => {
          const hasRenewals = day.renewals.length > 0;
          const isSelected = selectedDate === day.date;
          const fullAmountText = formatCurrency(day.totalDue, currency);
          const cellAmountCompact = new Intl.NumberFormat(undefined, {
            style: 'currency',
            currency,
            maximumFractionDigits: 0,
          }).format(Math.round(day.totalDue));
          const label = `${day.weekdayShort} ${day.monthShort} ${day.dayNumber}${
            hasRenewals
              ? `, ${day.renewals.length} renewal${day.renewals.length > 1 ? 's' : ''} totaling ${fullAmountText}`
              : ', no renewals'
          }`;

          return (
            <button
              key={day.date}
              type="button"
              role="option"
              aria-selected={isSelected}
              aria-label={label}
              onClick={() => setSelectedDate((curr) => (curr === day.date ? null : day.date))}
              className={`group flex flex-col items-center justify-between py-2 sm:py-2.5 px-0.5 sm:px-1.5 rounded-lg border text-center transition-colors min-h-[76px] min-w-0 ${
                isSelected
                  ? 'bg-teal-700 border-teal-700 text-white'
                  : day.isToday
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : hasRenewals
                      ? 'bg-teal-50/60 border-teal-200 text-slate-900 hover:border-teal-400 hover:bg-teal-50'
                      : 'bg-white border-slate-200/80 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span
                className={`text-[11px] font-medium ${
                  isSelected || day.isToday ? 'text-white/80' : 'text-slate-500'
                }`}
              >
                {day.weekdayShort}
              </span>

              <span className="font-mono tabular-nums text-sm font-semibold leading-none my-1">
                {day.dayNumber}
              </span>

              <div className="h-4 flex items-center justify-center w-full">
                {hasRenewals ? (
                  <span
                    className={`font-mono tabular-nums text-[10px] font-medium whitespace-nowrap ${
                      isSelected || day.isToday ? 'text-teal-100' : 'text-teal-800'
                    }`}
                  >
                    <span className="sm:hidden">{cellAmountCompact}</span>
                    <span className="hidden sm:inline">{formatCurrency(day.totalDue, currency, true)}</span>
                  </span>
                ) : (
                  <span
                    className={`text-[10px] ${
                      isSelected || day.isToday ? 'text-white/50' : 'text-slate-300'
                    }`}
                    aria-hidden="true"
                  >
                    —
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Day / Window Renewal Detail Rows */}
      <div className="border-t border-slate-100 pt-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-semibold text-slate-600">
            {selectedDate
              ? `Renewals on ${formatShortDate(selectedDate)}`
              : `Scheduled in this ${daysToShow}-day window`}
          </h3>
          {selectedDate && visibleRenewals.length > 0 && (
            <span className="font-mono tabular-nums text-xs font-medium text-slate-700">
              {formatCurrency(
                visibleRenewals.reduce((s, r) => s + r.subscription.amount, 0),
                currency,
              )}
            </span>
          )}
        </div>

        {visibleRenewals.length === 0 ? (
          <div className="py-5 px-4 rounded-lg bg-slate-50/70 flex items-center gap-3 text-sm text-slate-500">
            <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              {selectedDate
                ? `No active subscriptions renew on ${formatShortDate(selectedDate)}.`
                : 'No active renewals fall in this date range.'}
            </span>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visibleRenewals.map((occ) => {
              const cat = getCategoryMeta(occ.subscription.category);
              const rowKey = `${occ.subscription.id}-${occ.date}`;
              const isRecording = recordingId === rowKey;
              const isDone = justRecordedKey === rowKey;
              const dueLabel =
                occ.daysFromReference === 0
                  ? 'Due today'
                  : occ.daysFromReference === 1
                    ? 'Tomorrow'
                    : occ.daysFromReference > 1
                      ? `In ${occ.daysFromReference} days`
                      : `${Math.abs(occ.daysFromReference)}d ago`;

              const urgencyClass =
                occ.daysFromReference <= 2 && occ.daysFromReference >= 0
                  ? 'text-amber-700 font-medium'
                  : 'text-slate-500';

              return (
                <li
                  key={rowKey}
                  className="py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {onSelectSubscription ? (
                        <button
                          type="button"
                          onClick={() => onSelectSubscription(occ.subscription)}
                          className="text-sm font-medium text-slate-900 hover:text-teal-700 transition-colors truncate text-left"
                        >
                          {occ.subscription.name}
                        </button>
                      ) : (
                        <span className="text-sm font-medium text-slate-900 truncate">
                          {occ.subscription.name}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                      <span>{cat.label}</span>
                      <span aria-hidden="true">·</span>
                      <span>{CYCLE_LABELS[occ.subscription.billingCycle]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatShortDate(occ.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span className={urgencyClass}>{dueLabel}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                      {formatCurrency(occ.subscription.amount, currency)}
                    </span>
                    <button
                      type="button"
                      disabled={isRecording}
                      onClick={() => handleLogPayment(occ.subscription, occ.date)}
                      aria-label={`Record payment for ${occ.subscription.name}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:border-teal-600 hover:text-teal-800 hover:bg-teal-50/50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      {isDone ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Logged</span>
                        </>
                      ) : (
                        <span>{isRecording ? 'Logging...' : 'Log Payment'}</span>
                      )}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
