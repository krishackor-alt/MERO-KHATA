import React, { useMemo, useState } from 'react';
import { Activity, ArrowRight, HandCoins, Landmark, PieChart, Zap } from 'lucide-react';
import { AppSettings, CreditItem, Transaction } from '../types';
import {
  addDaysMidnight,
  formatCalendarDate,
  SalaryCycleWindow,
  toISODate,
} from '../utils/calendar';
import { formatCurrency, getCategoryMeta } from '../utils/currency';

interface SpendingVisualsStripProps {
  settings: AppSettings;
  cycleWindow: SalaryCycleWindow;
  cycleTransactions: Transaction[];
  allTransactions: Transaction[];
  creditLedger: CreditItem[];
  budgetPercent: number;
  totalBudgetedSpend: number;
  safeDailySpend: number;
  onNavigateToCredit: () => void;
}

export const SpendingVisualsStrip: React.FC<SpendingVisualsStripProps> = ({
  settings,
  cycleWindow,
  cycleTransactions,
  allTransactions,
  creditLedger,
  budgetPercent,
  totalBudgetedSpend,
  safeDailySpend,
  onNavigateToCredit,
}) => {
  const { currency, calendar, privacyMode, customCategories, monthlyBudgetLimit } =
    settings;
  const todayISO = toISODate();

  // 1. Animated Gradient Budget Ring metrics
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const clampedPct = Math.max(0, Math.min(100, budgetPercent));
  const strokeDashoffset = circumference - (clampedPct / 100) * circumference;
  const ringGradId =
    budgetPercent > 100
      ? 'ringGradOver'
      : budgetPercent >= 80
      ? 'ringGradWarn'
      : 'ringGradOk';

  // 2. Last 7 days daily spending rhythm + SVG trend curve coordinates
  const sevenDayBars = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => {
      const dateISO = toISODate(addDaysMidnight(todayISO, i - 6));
      const d = addDaysMidnight(todayISO, i - 6);
      const shortDay = new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
      }).format(d);
      return {
        dateISO,
        shortDay: i === 6 ? 'Today' : shortDay.slice(0, 2),
        formattedDate: formatCalendarDate(dateISO, calendar, {
          includeYear: false,
        }),
        spend: 0,
      };
    });

    const lookup = new Map(days.map((d) => [d.dateISO, d]));
    for (const tx of allTransactions) {
      const target = lookup.get(tx.date);
      if (!target) continue;
      if (
        tx.type === 'expense' ||
        (tx.type === 'credit' &&
          tx.creditDirection !== 'receivable' &&
          tx.creditTerm !== 'long-term')
      ) {
        target.spend += tx.amount;
      }
    }

    const maxSpend = Math.max(1, ...days.map((d) => d.spend));

    // Normalized polyline coordinates inside a 210x34 SVG viewBox
    const points = days
      .map((d, idx) => {
        const x = 15 + idx * 30;
        const y = 30 - (d.spend / maxSpend) * 24;
        return `${x},${y.toFixed(1)}`;
      })
      .join(' ');

    return { days, maxSpend, points };
  }, [allTransactions, calendar, todayISO]);

  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(6);
  const activeDay = sevenDayBars.days[selectedDayIdx] || sevenDayBars.days[6];

  // 3. Cycle Top Categories with Real Multi-Segment SVG Donut
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    for (const tx of cycleTransactions) {
      if (
        tx.type === 'expense' ||
        (tx.type === 'credit' &&
          tx.creditDirection !== 'receivable' &&
          tx.creditTerm !== 'long-term')
      ) {
        map.set(tx.category, (map.get(tx.category) || 0) + tx.amount);
        total += tx.amount;
      }
    }

    const sorted = Array.from(map.entries())
      .map(([category, amount]) => {
        const meta = getCategoryMeta(category, customCategories);
        return {
          category,
          amount,
          color: meta.color,
          pct: total > 0 ? (amount / total) * 100 : 0,
        };
      })
      .sort((a, b) => b.amount - a.amount);

    const donutR = 28;
    const donutCirc = 2 * Math.PI * donutR;
    let cumulative = 0;
    const segments = sorted.slice(0, 5).map((item) => {
      const segLen = (item.pct / 100) * donutCirc;
      const offset = -cumulative;
      cumulative += segLen;
      return {
        ...item,
        dashArray: `${Math.max(2, segLen)} ${donutCirc}`,
        dashOffset: offset,
      };
    });

    return { items: sorted, segments, total, donutR };
  }, [cycleTransactions, customCategories]);

  const [hoveredCat, setHoveredCat] = useState<string | null>(null);

  // 4. Short-Term vs Long-Term Credit Health Summary
  const creditSummary = useMemo(() => {
    let shortPay = 0;
    let shortRec = 0;
    let longPay = 0;
    let longRec = 0;

    for (const cr of creditLedger) {
      const rem = Math.max(0, cr.totalAmount - cr.paidAmount);
      if (cr.status === 'settled' || rem <= 0) continue;
      if (cr.creditTerm === 'long-term') {
        if (cr.direction === 'payable') longPay += rem;
        else longRec += rem;
      } else {
        if (cr.direction === 'payable') shortPay += rem;
        else shortRec += rem;
      }
    }

    return { shortPay, shortRec, longPay, longRec };
  }, [creditLedger]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-slideUp">
      {/* 1. Animated Gradient Budget Ring Gauge */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-sm flex items-center gap-4 card-interactive">
        <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
          <svg
            viewBox="0 0 92 92"
            className="w-24 h-24 -rotate-90 drop-shadow-sm"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="ringGradOk" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#10b981" />
                <stop offset="100%" stopColor="#14b8a6" />
              </linearGradient>
              <linearGradient id="ringGradWarn" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#f97316" />
              </linearGradient>
              <linearGradient id="ringGradOver" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#f43f5e" />
                <stop offset="100%" stopColor="#dc2626" />
              </linearGradient>
            </defs>
            <circle
              cx="46"
              cy="46"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              className="text-slate-100 dark:text-slate-800"
            />
            <circle
              cx="46"
              cy="46"
              r={radius}
              fill="none"
              stroke={`url(#${ringGradId})`}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-700 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-tight">
            <span className="text-base font-extrabold text-slate-900 dark:text-white">
              {budgetPercent.toFixed(0)}%
            </span>
            <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
              {budgetPercent > 100
                ? 'Over'
                : budgetPercent >= 80
                ? 'Watch'
                : 'Healthy'}
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Cycle Budget Health
          </div>
          <div className="text-base font-extrabold text-slate-900 dark:text-white truncate">
            {formatCurrency(totalBudgetedSpend, currency, { privacyMode })}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
            of {formatCurrency(monthlyBudgetLimit, currency, { privacyMode })} limit
          </div>
          {cycleWindow.isCurrentCycle && (
            <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 pt-0.5">
              {formatCurrency(safeDailySpend, currency, { privacyMode })}/day safe left
            </div>
          )}
        </div>
      </div>

      {/* 2. Interactive 7-Day Spending Rhythm Bar + Animated Trend Curve */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-sm space-y-2.5 card-interactive">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-white">
            <Activity className="w-4 h-4 text-crimson-500" />
            <span>7-Day Spending Rhythm</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
            {activeDay.formattedDate}:{' '}
            {formatCurrency(activeDay.spend, currency, { privacyMode })}
          </span>
        </div>

        {/* SVG Animated Trend Curve */}
        <svg
          viewBox="0 0 210 34"
          className="w-full h-7 overflow-visible"
          aria-hidden="true"
        >
          <polyline
            fill="none"
            stroke="rgb(var(--accent-500))"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={sevenDayBars.points}
            className="animate-drawLine opacity-80"
          />
          {sevenDayBars.days.map((d, idx) => {
            const x = 15 + idx * 30;
            const y = 30 - (d.spend / sevenDayBars.maxSpend) * 24;
            const isSelected = idx === selectedDayIdx;
            return (
              <circle
                key={d.dateISO}
                cx={x}
                cy={y}
                r={isSelected ? 3.5 : 2}
                fill={
                  isSelected ? 'rgb(var(--accent-600))' : 'rgb(var(--accent-400))'
                }
                className="transition-all duration-200"
              />
            );
          })}
        </svg>

        <div className="grid grid-cols-7 gap-1.5 items-end h-14">
          {sevenDayBars.days.map((day, idx) => {
            const pct =
              sevenDayBars.maxSpend > 0
                ? Math.round((day.spend / sevenDayBars.maxSpend) * 100)
                : 0;
            const barHeight = day.spend > 0 ? Math.max(16, pct) : 7;
            const isSelected = idx === selectedDayIdx;
            const isToday = idx === 6;

            return (
              <button
                key={day.dateISO}
                type="button"
                onClick={() => setSelectedDayIdx(idx)}
                onMouseEnter={() => setSelectedDayIdx(idx)}
                className="flex flex-col items-center justify-end h-full gap-1 group focus:outline-none"
                title={`${day.formattedDate}: ${formatCurrency(
                  day.spend,
                  currency,
                  { privacyMode }
                )}`}
              >
                <div className="w-full flex-1 flex items-end justify-center">
                  <div
                    className={`w-full max-w-[22px] rounded-t-md transition-all duration-500 ease-out ${
                      isSelected
                        ? 'bg-gradient-to-t from-crimson-600 to-rose-400 shadow-sm'
                        : isToday
                        ? 'bg-crimson-500/70'
                        : day.spend > 0
                        ? 'bg-slate-300 dark:bg-slate-700 group-hover:bg-crimson-400/70'
                        : 'bg-slate-200/70 dark:bg-slate-800'
                    }`}
                    style={{ height: `${barHeight}%` }}
                  />
                </div>
                <span
                  className={`text-[10px] leading-none ${
                    isSelected
                      ? 'font-extrabold text-crimson-600 dark:text-crimson-400'
                      : 'text-slate-400'
                  }`}
                >
                  {day.shortDay}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Real Multi-Segment SVG Category Donut Chart */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-sm space-y-3 card-interactive">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-white">
            <PieChart className="w-4 h-4 text-crimson-500" />
            <span>Category Mix</span>
          </div>
          <span className="text-[11px] font-semibold text-slate-400">
            {categoryBreakdown.items.length} categories
          </span>
        </div>

        {categoryBreakdown.items.length === 0 ? (
          <p className="text-xs text-slate-400 italic py-4">
            No cycle spending recorded yet.
          </p>
        ) : (
          <div className="flex items-center gap-4">
            <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 76 76" className="w-20 h-20 -rotate-90">
                <circle
                  cx="38"
                  cy="38"
                  r={categoryBreakdown.donutR}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  className="text-slate-100 dark:text-slate-800"
                />
                {categoryBreakdown.segments.map((seg) => (
                  <circle
                    key={seg.category}
                    cx="38"
                    cy="38"
                    r={categoryBreakdown.donutR}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={hoveredCat === seg.category ? '12' : '10'}
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                    className="transition-all duration-300 cursor-pointer"
                    onMouseEnter={() => setHoveredCat(seg.category)}
                    onMouseLeave={() => setHoveredCat(null)}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex items-center justify-center text-[10px] font-extrabold text-slate-700 dark:text-slate-200">
                {formatCurrency(categoryBreakdown.total, currency, {
                  compact: true,
                  privacyMode,
                })}
              </div>
            </div>

            <div className="flex-1 min-w-0 space-y-1.5">
              {categoryBreakdown.items.slice(0, 4).map((item) => (
                <div
                  key={item.category}
                  onMouseEnter={() => setHoveredCat(item.category)}
                  onMouseLeave={() => setHoveredCat(null)}
                  className={`flex items-center justify-between gap-2 text-xs px-1.5 py-0.5 rounded-lg transition ${
                    hoveredCat === item.category
                      ? 'bg-slate-100 dark:bg-slate-800'
                      : ''
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                      {item.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] font-bold text-slate-900 dark:text-white">
                      {formatCurrency(item.amount, currency, {
                        compact: true,
                        privacyMode,
                      })}
                    </span>
                    <span className="text-[10px] text-slate-400 w-7 text-right">
                      {item.pct.toFixed(0)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 4. Short-Term vs Long-Term Credit Health Mini-Card */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-sm flex flex-col justify-between space-y-3 card-interactive">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-white">
            <HandCoins className="w-4 h-4 text-amber-500" />
            <span>Short-Term vs Long-Term Credit</span>
          </div>
          <button
            type="button"
            onClick={onNavigateToCredit}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-crimson-600 dark:text-crimson-400 hover:underline"
          >
            <span>Open Ledger</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/20 space-y-1">
            <div className="flex items-center gap-1 font-bold text-sky-700 dark:text-sky-300 text-[11px]">
              <Zap className="w-3.5 h-3.5 text-sky-500" />
              <span>Short-Term</span>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              Pay:{' '}
              <strong className="text-amber-600 dark:text-amber-400">
                {formatCurrency(creditSummary.shortPay, currency, {
                  compact: true,
                  privacyMode,
                })}
              </strong>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              Rec:{' '}
              <strong className="text-cyan-600 dark:text-cyan-400">
                {formatCurrency(creditSummary.shortRec, currency, {
                  compact: true,
                  privacyMode,
                })}
              </strong>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-violet-500/10 border border-violet-500/20 space-y-1">
            <div className="flex items-center gap-1 font-bold text-violet-700 dark:text-violet-300 text-[11px]">
              <Landmark className="w-3.5 h-3.5 text-violet-500" />
              <span>Long-Term</span>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              Owed:{' '}
              <strong className="text-rose-600 dark:text-rose-400">
                {formatCurrency(creditSummary.longPay, currency, {
                  compact: true,
                  privacyMode,
                })}
              </strong>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              Rec:{' '}
              <strong className="text-emerald-600 dark:text-emerald-400">
                {formatCurrency(creditSummary.longRec, currency, {
                  compact: true,
                  privacyMode,
                })}
              </strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
