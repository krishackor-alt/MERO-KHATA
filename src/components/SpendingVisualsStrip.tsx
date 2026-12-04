import React, { useMemo, useState } from 'react';
import { Activity, PieChart } from 'lucide-react';
import { AppSettings, Transaction } from '../types';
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
  budgetPercent: number;
  totalBudgetedSpend: number;
  safeDailySpend: number;
}

export const SpendingVisualsStrip: React.FC<SpendingVisualsStripProps> = ({
  settings,
  cycleWindow,
  cycleTransactions,
  allTransactions,
  budgetPercent,
  totalBudgetedSpend,
  safeDailySpend,
}) => {
  const { currency, calendar, privacyMode, customCategories, monthlyBudgetLimit } =
    settings;
  const todayISO = toISODate();

  // Animated Budget Ring metrics (r = 34 -> circumference = ~213.63)
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const clampedPct = Math.max(0, Math.min(100, budgetPercent));
  const strokeDashoffset = circumference - (clampedPct / 100) * circumference;
  const ringStroke =
    budgetPercent > 100
      ? '#f43f5e'
      : budgetPercent >= 80
      ? '#f59e0b'
      : '#10b981';

  // Last 7 days daily spending rhythm (cash expense + payable udharo)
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
        (tx.type === 'credit' && tx.creditDirection !== 'receivable')
      ) {
        target.spend += tx.amount;
      }
    }

    const maxSpend = Math.max(1, ...days.map((d) => d.spend));
    return { days, maxSpend };
  }, [allTransactions, calendar, todayISO]);

  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(6);
  const activeDay = sevenDayBars.days[selectedDayIdx] || sevenDayBars.days[6];

  // Top categories breakdown for current cycle
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    for (const tx of cycleTransactions) {
      if (
        tx.type === 'expense' ||
        (tx.type === 'credit' && tx.creditDirection !== 'receivable')
      ) {
        map.set(tx.category, (map.get(tx.category) || 0) + tx.amount);
        total += tx.amount;
      }
    }
    const items = Array.from(map.entries())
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

    return { items, total };
  }, [cycleTransactions, customCategories]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 animate-slideUp">
      {/* 1. Animated Budget Ring Gauge */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-sm flex items-center gap-4 hover:shadow-md transition">
        <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
          <svg
            viewBox="0 0 84 84"
            className="w-20 h-20 -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="42"
              cy="42"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="7"
              className="text-slate-100 dark:text-slate-800"
            />
            <circle
              cx="42"
              cy="42"
              r={radius}
              fill="none"
              stroke={ringStroke}
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-700 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-tight">
            <span className="text-sm font-extrabold text-slate-900 dark:text-white">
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
          <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
            {formatCurrency(totalBudgetedSpend, currency, { privacyMode })}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            of {formatCurrency(monthlyBudgetLimit, currency, { privacyMode })} limit
          </div>
          {cycleWindow.isCurrentCycle && (
            <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              {formatCurrency(safeDailySpend, currency, { privacyMode })}/day safe
            </div>
          )}
        </div>
      </div>

      {/* 2. Interactive 7-Day Spending Rhythm Sparkline / Bar Chart */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-sm space-y-2.5 hover:shadow-md transition">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-white">
            <Activity className="w-4 h-4 text-crimson-500" />
            <span>7-Day Rhythm</span>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
            {activeDay.formattedDate}:{' '}
            {formatCurrency(activeDay.spend, currency, { privacyMode })}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5 items-end h-16 pt-1">
          {sevenDayBars.days.map((day, idx) => {
            const pct =
              sevenDayBars.maxSpend > 0
                ? Math.round((day.spend / sevenDayBars.maxSpend) * 100)
                : 0;
            const barHeight = day.spend > 0 ? Math.max(14, pct) : 6;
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
                    className={`w-full max-w-[20px] rounded-t-md transition-all duration-500 ease-out ${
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

      {/* 3. Cycle Top Categories Proportion Strip */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-sm space-y-2.5 hover:shadow-md transition">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-white">
            <PieChart className="w-4 h-4 text-crimson-500" />
            <span>Top Categories</span>
          </div>
          <span className="text-[11px] font-semibold text-slate-400">
            {categoryBreakdown.items.length} active
          </span>
        </div>

        {categoryBreakdown.items.length === 0 ? (
          <p className="text-xs text-slate-400 italic py-3">
            No cycle spending recorded yet.
          </p>
        ) : (
          <>
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
              {categoryBreakdown.items.slice(0, 5).map((item) => (
                <div
                  key={item.category}
                  className="h-full transition-all duration-500"
                  style={{
                    width: `${Math.max(3, item.pct)}%`,
                    backgroundColor: item.color,
                  }}
                  title={`${item.category}: ${item.pct.toFixed(0)}%`}
                />
              ))}
            </div>

            <div className="space-y-1.5">
              {categoryBreakdown.items.slice(0, 3).map((item) => (
                <div
                  key={item.category}
                  className="flex items-center justify-between gap-2 text-xs"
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
          </>
        )}
      </div>
    </div>
  );
};
