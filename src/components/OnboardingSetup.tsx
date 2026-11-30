import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  Database,
  Moon,
  Palette,
  Sparkles,
  Sun,
  User,
} from 'lucide-react';
import {
  AccentColor,
  AppSettings,
  CalendarMode,
  CurrencyCode,
  ThemeMode,
} from '../types';
import { ACCENT_THEMES, CURRENCIES } from '../utils/currency';
import {
  formatCycleRangeLabel,
  getSalaryCycleWindow,
  toDevanagariDigits,
} from '../utils/calendar';

export interface OnboardingResult {
  profileName: string;
  personalMotto: string;
  theme: ThemeMode;
  accentColor: AccentColor;
  currency: CurrencyCode;
  calendar: CalendarMode;
  salaryCycleDay: number;
  monthlyBudgetLimit: number;
  startWithDemo: boolean;
}

interface OnboardingSetupProps {
  initialSettings: AppSettings;
  onPreviewThemeAccent: (theme: ThemeMode, accentColor: AccentColor) => void;
  onComplete: (result: OnboardingResult) => void;
  onSkip: () => void;
}

const SUGGESTED_BUDGET_BY_CURRENCY: Record<CurrencyCode, number> = {
  NPR: 55000,
  KRW: 550000,
  GBP: 450,
};

export const OnboardingSetup: React.FC<OnboardingSetupProps> = ({
  initialSettings,
  onPreviewThemeAccent,
  onComplete,
  onSkip,
}) => {
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1
  const [profileName, setProfileName] = useState(initialSettings.profileName);
  const [personalMotto, setPersonalMotto] = useState(
    initialSettings.personalMotto || 'Track mindfully, save consistently'
  );
  const [theme, setTheme] = useState<ThemeMode>(initialSettings.theme);
  const [accentColor, setAccentColor] = useState<AccentColor>(
    initialSettings.accentColor
  );

  // Step 2
  const [currency, setCurrency] = useState<CurrencyCode>(
    initialSettings.currency
  );
  const [calendar, setCalendar] = useState<CalendarMode>(
    initialSettings.calendar
  );
  const [salaryCycleDay, setSalaryCycleDay] = useState<number>(
    initialSettings.salaryCycleDay || 1
  );
  const [monthlyBudgetLimit, setMonthlyBudgetLimit] = useState<string>(
    String(
      initialSettings.monthlyBudgetLimit ||
        SUGGESTED_BUDGET_BY_CURRENCY[initialSettings.currency]
    )
  );
  const [budgetEdited, setBudgetEdited] = useState(false);
  const [startWithDemo, setStartWithDemo] = useState(false);

  const handleThemeSelect = (nextTheme: ThemeMode) => {
    setTheme(nextTheme);
    onPreviewThemeAccent(nextTheme, accentColor);
  };

  const handleAccentSelect = (nextAccent: AccentColor) => {
    setAccentColor(nextAccent);
    onPreviewThemeAccent(theme, nextAccent);
  };

  const handleCurrencySelect = (nextCurrency: CurrencyCode) => {
    setCurrency(nextCurrency);
    if (!budgetEdited) {
      setMonthlyBudgetLimit(String(SUGGESTED_BUDGET_BY_CURRENCY[nextCurrency]));
    }
  };

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedBudget = parseFloat(monthlyBudgetLimit);
    const maxDay = calendar === 'BS' ? 32 : 31;
    onComplete({
      profileName: profileName.trim(),
      personalMotto: personalMotto.trim(),
      theme,
      accentColor,
      currency,
      calendar,
      salaryCycleDay: Math.max(
        1,
        Math.min(maxDay, Math.round(salaryCycleDay || 1))
      ),
      monthlyBudgetLimit:
        Number.isFinite(parsedBudget) && parsedBudget >= 0
          ? parsedBudget
          : SUGGESTED_BUDGET_BY_CURRENCY[currency],
      startWithDemo,
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-3 sm:p-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/70">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-crimson-500 to-crimson-700 text-white flex items-center justify-center shadow-md shadow-crimson-500/20">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Mero Khata
                </h1>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-crimson-50 text-crimson-600 dark:bg-crimson-500/15 dark:text-crimson-400">
                  मेरो खाता
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Step {step} of 2 • Personal Setup
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkip}
            className="text-xs font-semibold text-slate-500 hover:text-crimson-600 dark:hover:text-crimson-400 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Skip
          </button>
        </div>

        {/* Step Progress Strip */}
        <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 flex">
          <div
            className={`h-full bg-crimson-600 transition-all duration-300 ${
              step === 1 ? 'w-1/2' : 'w-full'
            }`}
          />
        </div>

        <form onSubmit={handleFinish} className="p-5 sm:p-6 space-y-5">
          {step === 1 ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <User className="w-5 h-5 text-crimson-500" />
                  <span>Personalize Your Khata</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Make it yours. You can change any of these later in Settings.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Your Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="e.g., Krish"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-crimson-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Personal Motto
                  </label>
                  <input
                    type="text"
                    value={personalMotto}
                    onChange={(e) => setPersonalMotto(e.target.value)}
                    placeholder="Track mindfully, save consistently"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-crimson-500"
                  />
                </div>
              </div>

              {/* Light vs Dark Mode */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Appearance Mode
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleThemeSelect('light')}
                    className={`p-3.5 rounded-2xl border text-left flex items-center justify-between transition ${
                      theme === 'light'
                        ? 'border-crimson-500 bg-crimson-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Sun className="w-5 h-5 text-amber-500" />
                      <div>
                        <p className="text-xs font-bold">Light Mode</p>
                        <p className="text-[11px] text-slate-400">Bright & crisp</p>
                      </div>
                    </div>
                    {theme === 'light' && (
                      <Check className="w-4 h-4 text-crimson-500" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleThemeSelect('dark')}
                    className={`p-3.5 rounded-2xl border text-left flex items-center justify-between transition ${
                      theme === 'dark'
                        ? 'border-crimson-500 bg-crimson-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Moon className="w-5 h-5 text-indigo-400" />
                      <div>
                        <p className="text-xs font-bold">Dark Mode</p>
                        <p className="text-[11px] text-slate-400">Easy on eyes</p>
                      </div>
                    </div>
                    {theme === 'dark' && (
                      <Check className="w-4 h-4 text-crimson-500" />
                    )}
                  </button>
                </div>
              </div>

              {/* Accent Color Swatches */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Palette className="w-4 h-4 text-crimson-500" />
                  <span>Accent Color</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(Object.keys(ACCENT_THEMES) as AccentColor[]).map((key) => {
                    const meta = ACCENT_THEMES[key];
                    const selected = accentColor === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleAccentSelect(key)}
                        className={`p-2.5 rounded-xl border flex items-center justify-between transition ${
                          selected
                            ? 'border-crimson-500 bg-crimson-500/10'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`w-4 h-4 rounded-full ${meta.swatchClass}`} />
                          <span className="text-xs font-semibold">{meta.label}</span>
                        </div>
                        {selected && <Check className="w-3.5 h-3.5 text-crimson-500" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-crimson-600 hover:bg-crimson-700 text-white shadow-md shadow-crimson-600/20 transition"
                >
                  <span>Next: Calendar & Budget</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (() => {
            const maxCycleDays = calendar === 'BS' ? 32 : 31;
            const displayedCycleDay = Math.min(
              maxCycleDays,
              Math.max(1, salaryCycleDay || 1)
            );
            const cyclePreview = getSalaryCycleWindow(
              displayedCycleDay,
              0,
              undefined,
              calendar
            );
            const cyclePreviewLabel = formatCycleRangeLabel(
              cyclePreview,
              calendar
            );

            return (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-crimson-500" />
                  <span>Calendar, Salary Cycle & Budget</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Set your defaults once so your header stays clean. You can always edit these in Settings later.
                </p>
              </div>

              {/* Calendar System First */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-crimson-500" />
                  <span>Calendar Format</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setCalendar('BS')}
                    className={`p-3 rounded-2xl border text-left flex items-center justify-between transition ${
                      calendar === 'BS'
                        ? 'border-crimson-500 bg-crimson-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold">BS (विक्रम संवत्)</p>
                      <p className="text-[11px] text-slate-400">
                        Bikram Sambat & BS cycle
                      </p>
                    </div>
                    {calendar === 'BS' && (
                      <Check className="w-4 h-4 text-crimson-500" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setCalendar('AD')}
                    className={`p-3 rounded-2xl border text-left flex items-center justify-between transition ${
                      calendar === 'AD'
                        ? 'border-crimson-500 bg-crimson-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold">AD (Gregorian)</p>
                      <p className="text-[11px] text-slate-400">
                        International dates
                      </p>
                    </div>
                    {calendar === 'AD' && (
                      <Check className="w-4 h-4 text-crimson-500" />
                    )}
                  </button>
                </div>
              </div>

              {/* Salary Cycle Day & Monthly Budget */}
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {calendar === 'BS'
                        ? 'BS Salary Cycle Start Day (१–३२ गते)'
                        : 'AD Salary Cycle Start Day (1–31)'}
                    </label>
                    <select
                      value={displayedCycleDay}
                      onChange={(e) => setSalaryCycleDay(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    >
                      {Array.from({ length: maxCycleDays }, (_, i) => i + 1).map(
                        (d) => (
                          <option key={d} value={d}>
                            {calendar === 'BS'
                              ? `Day ${d} (${toDevanagariDigits(d)} गते) of BS month`
                              : `Day ${d} of every month`}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Monthly Budget Limit ({CURRENCIES[currency].symbol})
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      value={monthlyBudgetLimit}
                      onChange={(e) => {
                        setBudgetEdited(true);
                        setMonthlyBudgetLimit(e.target.value);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Cycle preview: <strong className="text-slate-700 dark:text-slate-200">{cyclePreviewLabel}</strong> ({cyclePreview.totalDays} days)
                </p>
              </div>

              {/* Understated Primary Currency */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Currency
                </label>
                <div
                  className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700"
                  role="group"
                  aria-label="Primary Currency"
                >
                  {(['NPR', 'KRW', 'GBP'] as CurrencyCode[]).map((code) => {
                    const meta = CURRENCIES[code];
                    const selected = currency === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => handleCurrencySelect(code)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                          selected
                            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {code} ({meta.symbol})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Starting Data Workspace */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-crimson-500" />
                  <span>Starting Workspace</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setStartWithDemo(false)}
                    className={`p-3.5 rounded-2xl border text-left flex items-start justify-between gap-2 transition ${
                      !startWithDemo
                        ? 'border-crimson-500 bg-crimson-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold">
                        Start Clean (Blank Khata)
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Recommended for personal daily use. Zero clutter.
                      </p>
                    </div>
                    {!startWithDemo && (
                      <Check className="w-4 h-4 text-crimson-500 shrink-0" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setStartWithDemo(true)}
                    className={`p-3.5 rounded-2xl border text-left flex items-start justify-between gap-2 transition ${
                      startWithDemo
                        ? 'border-crimson-500 bg-crimson-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold">
                        Explore with Sample Data
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Pre-filled wallets, future costs & notes to preview.
                      </p>
                    </div>
                    {startWithDemo && (
                      <Check className="w-4 h-4 text-crimson-500 shrink-0" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-crimson-600 hover:bg-crimson-700 text-white shadow-md shadow-crimson-600/20 transition"
                >
                  <span>Finish & Open My Khata</span>
                  <Check className="w-4 h-4" />
                </button>
              </div>
            </div>
            );
          })()}
        </form>
      </div>
    </div>
  );
};
