import React, { useEffect, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { CalendarMode } from '../types';
import {
  addBsMonths,
  adToBs,
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  BS_MONTH_NAMES_EN,
  BS_MONTH_NAMES_NP,
  bsToAd,
  formatCalendarDate,
  getBsDaysInMonth,
  toDevanagariDigits,
  toISODate,
} from '../utils/calendar';

interface CalendarDateInputProps {
  value: string;
  onChange: (isoDate: string) => void;
  calendar: CalendarMode;
  required?: boolean;
  allowClear?: boolean;
  placeholder?: string;
  className?: string;
  title?: string;
}

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const BS_YEARS = Array.from(
  { length: BS_MAX_YEAR - BS_MIN_YEAR + 1 },
  (_, i) => BS_MIN_YEAR + i
);

export const CalendarDateInput: React.FC<CalendarDateInputProps> = ({
  value,
  onChange,
  calendar,
  required = false,
  allowClear = false,
  placeholder = 'Select BS date',
  className = '',
  title,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const todayISO = toISODate();
  const todayBs = adToBs(todayISO);
  const selectedBs = value ? adToBs(value) : null;

  const [viewYear, setViewYear] = useState<number>(
    () => (selectedBs || todayBs).year
  );
  const [viewMonth, setViewMonth] = useState<number>(
    () => (selectedBs || todayBs).month
  );

  // Sync displayed BS month when opening or when value changes externally
  useEffect(() => {
    if (!isOpen) return;
    const base = value ? adToBs(value) : adToBs(todayISO);
    const clampedYear = Math.max(BS_MIN_YEAR, Math.min(BS_MAX_YEAR, base.year));
    setViewYear(clampedYear);
    setViewMonth(base.month);
  }, [isOpen, value, todayISO]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (calendar === 'AD') {
    return (
      <input
        type="date"
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={className}
        title={title}
      />
    );
  }

  const daysInMonth = getBsDaysInMonth(viewYear, viewMonth);
  const firstWeekday = bsToAd(viewYear, viewMonth, 1).getDay();
  const canGoPrev = !(viewYear <= BS_MIN_YEAR && viewMonth === 1);
  const canGoNext = !(viewYear >= BS_MAX_YEAR && viewMonth === 12);

  const handleShiftMonth = (delta: number) => {
    const next = addBsMonths(viewYear, viewMonth, delta);
    if (next.year < BS_MIN_YEAR || next.year > BS_MAX_YEAR) return;
    setViewYear(next.year);
    setViewMonth(next.month);
  };

  const handleSelectDay = (day: number) => {
    const adDate = bsToAd(viewYear, viewMonth, day);
    onChange(toISODate(adDate));
    setIsOpen(false);
  };

  const handleSelectToday = () => {
    onChange(todayISO);
    setIsOpen(false);
  };

  const displayLabel = value
    ? `${formatCalendarDate(value, 'BS', { includeYear: true })} (${toDevanagariDigits(
        adToBs(value).day
      )} ${adToBs(value).monthNameNp})`
    : placeholder;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        title={title || 'Pick date in Bikram Sambat (BS) calendar'}
        className={`flex items-center justify-between gap-2 text-left cursor-pointer focus:outline-none focus:ring-2 focus:ring-crimson-500 ${className}`}
      >
        <span
          className={`truncate ${
            value ? '' : 'text-slate-400 font-normal'
          }`}
        >
          {displayLabel}
        </span>
        <Calendar className="w-3.5 h-3.5 text-crimson-500 shrink-0" />
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/60 backdrop-blur-sm"
          onClick={() => setIsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Bikram Sambat Calendar Date Picker"
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/80">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-crimson-500" />
                <div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                    Bikram Sambat Calendar (विक्रम संवत्)
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {BS_MONTH_NAMES_EN[viewMonth - 1]}{' '}
                    {viewYear} • {BS_MONTH_NAMES_NP[viewMonth - 1]}{' '}
                    {toDevanagariDigits(viewYear)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition"
                aria-label="Close BS calendar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Month / Year Navigation */}
            <div className="px-3 py-2.5 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={!canGoPrev}
                onClick={() => handleShiftMonth(-1)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition"
                aria-label="Previous BS Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5 flex-1 justify-center">
                <select
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  aria-label="BS Month"
                  className="px-2 py-1 rounded-lg text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  {BS_MONTH_NAMES_EN.map((name, idx) => (
                    <option key={name} value={idx + 1}>
                      {name} ({BS_MONTH_NAMES_NP[idx]})
                    </option>
                  ))}
                </select>

                <select
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  aria-label="BS Year"
                  className="px-2 py-1 rounded-lg text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  {BS_YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y} BS
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={!canGoNext}
                onClick={() => handleShiftMonth(1)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition"
                aria-label="Next BS Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Weekday Header + Day Grid */}
            <div className="p-3">
              <div className="grid grid-cols-7 gap-1 mb-1">
                {WEEKDAY_HEADERS.map((wd, idx) => (
                  <div
                    key={wd}
                    className={`text-center text-[10px] font-bold py-1 ${
                      idx === 6
                        ? 'text-rose-500'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {wd}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: firstWeekday }).map((_, i) => (
                  <div key={`empty-${i}`} className="h-9" />
                ))}

                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(
                  (day) => {
                    const isToday =
                      todayBs.year === viewYear &&
                      todayBs.month === viewMonth &&
                      todayBs.day === day;
                    const isSelected =
                      selectedBs !== null &&
                      selectedBs.year === viewYear &&
                      selectedBs.month === viewMonth &&
                      selectedBs.day === day;
                    const colIdx = (firstWeekday + day - 1) % 7;
                    const isSaturday = colIdx === 6;

                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => handleSelectDay(day)}
                        className={`h-9 rounded-xl flex flex-col items-center justify-center leading-none transition border ${
                          isSelected
                            ? 'bg-crimson-600 text-white border-crimson-600 shadow-sm'
                            : isToday
                            ? 'bg-crimson-500/10 text-crimson-600 dark:text-crimson-400 border-crimson-500/40 font-extrabold'
                            : isSaturday
                            ? 'border-transparent text-rose-500 hover:bg-rose-500/10'
                            : 'border-transparent text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="text-xs font-bold">{day}</span>
                        <span
                          className={`text-[9px] mt-0.5 ${
                            isSelected ? 'text-white/85' : 'text-slate-400'
                          }`}
                        >
                          {toDevanagariDigits(day)}
                        </span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-3 py-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/60">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectToday}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-crimson-500/10 text-crimson-600 dark:text-crimson-400 hover:bg-crimson-500/20 transition"
                >
                  Today (आज)
                </button>
                {allowClear && value && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('');
                      setIsOpen(false);
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
                  >
                    Clear
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-3 py-1 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
