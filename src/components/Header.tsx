import React from 'react';
import {
  BookOpen,
  Calendar,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Settings,
} from 'lucide-react';
import { AppSettings, CurrencyCode } from '../types';
import { CURRENCIES } from '../utils/currency';
import { formatCalendarDate, toISODate } from '../utils/calendar';

interface HeaderProps {
  settings: AppSettings;
  isSettingsOpen: boolean;
  onCurrencyChange: (newCurrency: CurrencyCode) => void;
  onCalendarToggle: () => void;
  onTogglePrivacy: () => void;
  onLockNow: () => void;
  onToggleSettings: () => void;
  onOpenAddModal: (defaultTab?: 'manual' | 'smart') => void;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  isSettingsOpen,
  onCurrencyChange,
  onCalendarToggle,
  onTogglePrivacy,
  onLockNow,
  onToggleSettings,
  onOpenAddModal,
}) => {
  const {
    currency,
    calendar,
    profileName,
    privacyMode,
    pinHash,
    visibleCurrencies,
    showHeaderQuickSwitchers,
  } = settings;

  const todayFormatted = formatCalendarDate(toISODate(), calendar, {
    includeYear: true,
    showDevanagari: calendar === 'BS',
  });

  const shownCurrencies: CurrencyCode[] =
    visibleCurrencies && visibleCurrencies.length > 0
      ? visibleCurrencies
      : ['NPR', 'KRW', 'GBP'];

  return (
    <header className="sticky top-0 z-30 safe-top border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-3">
        <div className="flex items-center justify-between gap-2.5">
          {/* Brand Logo & Personalized Greeting */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-crimson-500 to-crimson-700 flex items-center justify-center text-white shadow-md shadow-crimson-500/20 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate">
                  {profileName.trim()
                    ? `Namaste, ${profileName.trim()}`
                    : 'Mero Khata'}
                </h1>
                <span className="text-[11px] sm:text-xs font-semibold px-2 py-0.5 rounded-full bg-crimson-50 text-crimson-600 dark:bg-crimson-500/15 dark:text-crimson-400 border border-crimson-200/60 dark:border-crimson-500/30 shrink-0">
                  मेरो खाता
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                <Calendar className="w-3 h-3 text-crimson-500 shrink-0" />
                <span className="truncate">{todayFormatted}</span>
              </p>
            </div>
          </div>

          {/* Minimal Controls (+ Optional Quick Switchers if enabled in Settings) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {showHeaderQuickSwitchers && (
              <>
                {shownCurrencies.length > 1 ? (
                  <div
                    className="hidden md:inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200/70 dark:border-slate-700/70"
                    role="group"
                    aria-label="Global Currency Switcher"
                  >
                    {shownCurrencies.map((code) => {
                      const active = currency === code;
                      const meta = CURRENCIES[code];
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => onCurrencyChange(code)}
                          className={`px-2 py-1 rounded-lg text-xs font-semibold transition-all flex items-center gap-1 ${
                            active
                              ? 'bg-white dark:bg-slate-900 text-crimson-600 dark:text-crimson-400 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                          title={`Switch currency to ${meta.name} (${meta.symbol})`}
                        >
                          <span>{meta.symbol}</span>
                          <span>{code}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <span className="hidden md:inline-flex px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-crimson-600 dark:text-crimson-400">
                    {CURRENCIES[currency].symbol} {currency}
                  </span>
                )}

                <button
                  type="button"
                  onClick={onCalendarToggle}
                  className="hidden sm:flex px-2.5 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-crimson-400 transition items-center gap-1"
                  title="Toggle between Bikram Sambat (BS) and Gregorian (AD) calendar"
                >
                  <Calendar className="w-3.5 h-3.5 text-crimson-500" />
                  <span>{calendar}</span>
                </button>
              </>
            )}

            {/* 1-Tap Privacy Mode Toggle */}
            <button
              type="button"
              onClick={onTogglePrivacy}
              className={`p-2 rounded-xl border transition ${
                privacyMode
                  ? 'border-crimson-500/40 bg-crimson-500/15 text-crimson-600 dark:text-crimson-400'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-crimson-500'
              }`}
              aria-label="Toggle privacy mode"
              title={privacyMode ? 'Show amounts' : 'Privacy mode (hide amounts)'}
            >
              {privacyMode ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>

            {/* Lock Now Button (only shown when PIN is set) */}
            {pinHash && (
              <button
                type="button"
                onClick={onLockNow}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-crimson-500 transition"
                aria-label="Lock app with PIN"
                title="Lock Khata"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}

            {/* Dedicated Settings View Toggle */}
            <button
              type="button"
              onClick={onToggleSettings}
              className={`p-2 rounded-xl border transition ${
                isSettingsOpen
                  ? 'border-crimson-500 bg-crimson-600 text-white shadow-sm'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-crimson-500'
              }`}
              aria-label="Open settings"
              title="Settings & Personalization"
            >
              <Settings className="w-4 h-4" />
            </button>

            {/* Desktop Add Entry Button (Manual + Smart Add tabs inside modal) */}
            <button
              type="button"
              onClick={() => onOpenAddModal('manual')}
              className="hidden sm:inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold bg-crimson-600 hover:bg-crimson-700 text-white shadow-sm shadow-crimson-600/25 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Add Entry</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
