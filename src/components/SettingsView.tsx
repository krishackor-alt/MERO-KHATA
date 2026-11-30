import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  ClipboardCopy,
  ClipboardPaste,
  Database,
  Download,
  Eye,
  EyeOff,
  Globe,
  HardDrive,
  History,
  KeyRound,
  LayoutGrid,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Tag,
  Trash2,
  Upload,
  User,
  X,
  Zap,
} from 'lucide-react';
import {
  AccentColor,
  AppSettings,
  CalendarMode,
  CurrencyCode,
  CustomCategory,
  MeroKhataBackup,
  QuickShortcut,
  SavingsAccount,
  ThemeMode,
  Transaction,
} from '../types';
import {
  adToBs,
  bsToAd,
  diffDaysMidnight,
  formatCalendarDate,
  formatCycleRangeLabel,
  getBsDaysInMonth,
  getSalaryCycleWindow,
  toDevanagariDigits,
  toISODate,
} from '../utils/calendar';
import { buildTransactionsCsv, downloadCsvFile } from '../utils/csvExport';
import {
  ACCENT_THEMES,
  CURRENCIES,
  DEFAULT_RATES_TO_NPR,
  getAllCategories,
  roundForCurrency,
} from '../utils/currency';
import {
  getDeviceGeminiKey,
  hashPin,
  setDeviceGeminiKey,
  verifyPin,
} from '../utils/security';
import { testGeminiApiKey } from '../utils/smartParser';
import {
  AutoSnapshot,
  parseBackupJson,
  StorageHealth,
} from '../utils/storage';
import { CalendarDateInput } from './CalendarDateInput';

interface SettingsViewProps {
  settings: AppSettings;
  savingsAccounts: SavingsAccount[];
  allTransactions: Transaction[];
  autoSnapshots: AutoSnapshot[];
  storageHealth: StorageHealth | null;
  onBack: () => void;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onCurrencyChange: (newCurrency: CurrencyCode) => void;
  onUpdateExchangeRates: (rates: Record<CurrencyCode, number>) => void;
  onExportBackup: () => void;
  onCopyBackupJson: () => Promise<boolean>;
  onRestoreBackup: (backup: MeroKhataBackup) => void;
  onCreateCheckpoint: () => void;
  onRestoreSnapshot: (snapshot: AutoSnapshot) => void;
  onDeleteSnapshot: (snapshotId: string) => void;
  onDownloadQuarantinedRaw: () => void;
  onClearQuarantinedRaw: () => void;
  onStartFresh: () => void;
  onResetDemoData: () => void;
  onRerunOnboarding: () => void;
}

type SettingsTab =
  | 'regional'
  | 'profile'
  | 'dashboard'
  | 'security'
  | 'data';

const CATEGORY_COLORS = [
  '#ef4444',
  '#10b981',
  '#6366f1',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#06b6d4',
  '#14b8a6',
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  savingsAccounts,
  allTransactions,
  autoSnapshots,
  storageHealth,
  onBack,
  onUpdateSettings,
  onCurrencyChange,
  onUpdateExchangeRates,
  onExportBackup,
  onCopyBackupJson,
  onRestoreBackup,
  onCreateCheckpoint,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onDownloadQuarantinedRaw,
  onClearQuarantinedRaw,
  onStartFresh,
  onResetDemoData,
  onRerunOnboarding,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('regional');

  // Exchange rates local inputs
  const [krwRateInput, setKrwRateInput] = useState(
    String(settings.exchangeRatesToNPR.KRW)
  );
  const [gbpRateInput, setGbpRateInput] = useState(
    String(settings.exchangeRatesToNPR.GBP)
  );
  const [ratesSavedNote, setRatesSavedNote] = useState(false);

  // PIN management state
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMessage, setPinMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Custom Category state
  const [catName, setCatName] = useState('');
  const [catNepali, setCatNepali] = useState('');
  const [catType, setCatType] = useState<'expense' | 'income' | 'both'>('expense');
  const [catColor, setCatColor] = useState(CATEGORY_COLORS[0]);

  // Quick Shortcut state
  const [qsEmoji, setQsEmoji] = useState('☕');
  const [qsLabel, setQsLabel] = useState('');
  const [qsAmount, setQsAmount] = useState('');
  const [qsCategory, setQsCategory] = useState('Food & Dining');
  const [qsType, setQsType] = useState<'expense' | 'income'>('expense');
  const [qsAccountId, setQsAccountId] = useState('');

  // Device-only Gemini API key state
  const [geminiKeyInput, setGeminiKeyInput] = useState(() =>
    getDeviceGeminiKey()
  );
  const [hasSavedGeminiKey, setHasSavedGeminiKey] = useState(() =>
    Boolean(getDeviceGeminiKey())
  );
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [isTestingGemini, setIsTestingGemini] = useState(false);
  const [geminiMessage, setGeminiMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Data confirmation state
  const [confirmFresh, setConfirmFresh] = useState(false);
  const [showPasteRestore, setShowPasteRestore] = useState(false);
  const [pastedJson, setPastedJson] = useState('');
  const [showSnapshots, setShowSnapshots] = useState(true);
  const [showBsCyclePicker, setShowBsCyclePicker] = useState(false);
  const [showExchangeRates, setShowExchangeRates] = useState(false);
  const [dataMessage, setDataMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const currencyMeta = CURRENCIES[settings.currency];
  const allCategories = getAllCategories(settings.customCategories);

  const handleSaveRates = (e: React.FormEvent) => {
    e.preventDefault();
    const krw = parseFloat(krwRateInput);
    const gbp = parseFloat(gbpRateInput);
    if (!Number.isFinite(krw) || krw <= 0 || !Number.isFinite(gbp) || gbp <= 0)
      return;
    onUpdateExchangeRates({
      NPR: 1,
      KRW: krw,
      GBP: gbp,
    });
    setRatesSavedNote(true);
    setTimeout(() => setRatesSavedNote(false), 2000);
  };

  const toggleCurrencyVisibility = (code: CurrencyCode) => {
    const currentlyVisible = settings.visibleCurrencies.includes(code);
    if (currentlyVisible) {
      if (settings.visibleCurrencies.length <= 1) return;
      const nextVisible = settings.visibleCurrencies.filter((c) => c !== code);
      onUpdateSettings({ visibleCurrencies: nextVisible });
      if (settings.currency === code) {
        onCurrencyChange(nextVisible[0]);
      }
    } else {
      onUpdateSettings({
        visibleCurrencies: [...settings.visibleCurrencies, code],
      });
    }
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    setPinMessage(null);

    if (settings.pinHash && !verifyPin(currentPin, settings.pinHash)) {
      setPinMessage({ type: 'error', text: 'Current PIN is incorrect.' });
      return;
    }
    if (!/^\d{4}$/.test(newPin)) {
      setPinMessage({ type: 'error', text: 'New PIN must be exactly 4 digits.' });
      return;
    }
    if (newPin !== confirmPin) {
      setPinMessage({ type: 'error', text: 'PIN confirmation does not match.' });
      return;
    }

    onUpdateSettings({ pinHash: hashPin(newPin) });
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setPinMessage({
      type: 'success',
      text: settings.pinHash
        ? 'PIN updated successfully!'
        : '4-digit PIN lock enabled!',
    });
  };

  const handleRemovePin = () => {
    if (settings.pinHash && !verifyPin(currentPin, settings.pinHash)) {
      setPinMessage({
        type: 'error',
        text: 'Enter your current PIN above to remove the lock.',
      });
      return;
    }
    onUpdateSettings({ pinHash: null });
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setPinMessage({ type: 'success', text: 'PIN lock removed.' });
  };

  const handleAddCustomCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = catName.trim();
    if (!trimmed) return;
    const exists = allCategories.some(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) return;

    const newCat: CustomCategory = {
      id: `cat-${Date.now()}`,
      name: trimmed,
      nepaliName: catNepali.trim() || undefined,
      type: catType,
      color: catColor,
    };

    onUpdateSettings({
      customCategories: [...settings.customCategories, newCat],
    });
    setCatName('');
    setCatNepali('');
  };

  const handleRemoveCustomCategory = (id: string) => {
    onUpdateSettings({
      customCategories: settings.customCategories.filter((c) => c.id !== id),
    });
  };

  const handleAddShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(qsAmount);
    if (!qsLabel.trim() || !Number.isFinite(num) || num <= 0) return;

    const newShortcut: QuickShortcut = {
      id: `qs-${Date.now()}`,
      label: qsLabel.trim(),
      emoji: qsEmoji.trim() || '⚡',
      amount: roundForCurrency(num, settings.currency),
      category: qsCategory,
      type: qsType,
      accountId: qsAccountId || undefined,
    };

    onUpdateSettings({
      quickShortcuts: [...settings.quickShortcuts, newShortcut],
    });
    setQsLabel('');
    setQsAmount('');
    setQsAccountId('');
  };

  const handleRemoveShortcut = (id: string) => {
    onUpdateSettings({
      quickShortcuts: settings.quickShortcuts.filter((q) => q.id !== id),
    });
  };

  const handleFileRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const raw = event.target?.result;
        if (typeof raw !== 'string') throw new Error('Invalid file.');
        const parsed = parseBackupJson(raw);
        onRestoreBackup(parsed);
        setDataMessage({
          type: 'success',
          text: `Restored ${parsed.transactions.length} transactions successfully (previous state auto-saved in Safety Snapshots).`,
        });
      } catch (err) {
        setDataMessage({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to restore JSON.',
        });
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handlePasteRestore = () => {
    try {
      const parsed = parseBackupJson(pastedJson);
      onRestoreBackup(parsed);
      setPastedJson('');
      setShowPasteRestore(false);
      setDataMessage({
        type: 'success',
        text: `Restored ${parsed.transactions.length} transactions from pasted JSON.`,
      });
    } catch (err) {
      setDataMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to parse pasted JSON.',
      });
    }
  };

  const handleCopyBackupClick = async () => {
    const ok = await onCopyBackupJson();
    setDataMessage(
      ok
        ? {
            type: 'success',
            text: 'Full JSON backup copied to clipboard (Gemini key excluded).',
          }
        : {
            type: 'error',
            text: 'Could not copy automatically. Use "Backup JSON" file download instead.',
          }
    );
  };

  const handleExportAllCsv = () => {
    const csv = buildTransactionsCsv(
      allTransactions,
      settings.currency,
      settings.calendar
    );
    downloadCsvFile(csv, `mero-khata-all-transactions-${toISODate()}.csv`);
  };

  return (
    <div className="space-y-5">
      {/* Top Settings Bar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-crimson-500" />
              <span>Settings & Personalization (सेटिङ्स)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage your currency, calendar, theme, layout widgets, privacy & backups.
            </p>
          </div>
        </div>
      </div>

      {/* Pill Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {(
          [
            {
              id: 'regional',
              label: 'Regional & Budget',
              icon: <Globe className="w-3.5 h-3.5" />,
            },
            {
              id: 'profile',
              label: 'Profile & Look',
              icon: <User className="w-3.5 h-3.5" />,
            },
            {
              id: 'dashboard',
              label: 'Dashboard & Shortcuts',
              icon: <LayoutGrid className="w-3.5 h-3.5" />,
            },
            {
              id: 'security',
              label: 'Privacy & PIN',
              icon: <Shield className="w-3.5 h-3.5" />,
            },
            {
              id: 'data',
              label: 'Categories & Data',
              icon: <Database className="w-3.5 h-3.5" />,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition ${
              activeTab === tab.id
                ? 'bg-crimson-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: Regional & Budget */}
      {activeTab === 'regional' && (() => {
        const todayISO = toISODate();
        const todayBs = adToBs(todayISO);
        const bsDaysThisMonth = getBsDaysInMonth(todayBs.year, todayBs.month);
        const bsFirstWeekday = bsToAd(todayBs.year, todayBs.month, 1).getDay();
        const maxCycleDays = settings.calendar === 'BS' ? 32 : 31;
        const displayedCycleDay =
          settings.calendar === 'BS'
            ? Math.min(32, Math.max(1, settings.salaryCycleDay))
            : Math.min(31, Math.max(1, settings.salaryCycleDay));
        const activeCyclePreview = getSalaryCycleWindow(
          settings.salaryCycleDay,
          0,
          todayISO,
          settings.calendar
        );
        const activeCyclePreviewLabel = formatCycleRangeLabel(
          activeCyclePreview,
          settings.calendar
        );

        return (
          <div className="space-y-5">
            {/* FIRST CARD: Calendar Format, Salary Cycle & Monthly Budget */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-crimson-500" />
                <span>Calendar Format, Salary Cycle & Monthly Budget</span>
              </h3>

              <div className="grid grid-cols-2 gap-3">
                {(['BS', 'AD'] as CalendarMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ calendar: mode });
                      if (mode === 'AD') setShowBsCyclePicker(false);
                    }}
                    className={`p-3 rounded-xl border text-left flex items-center justify-between transition ${
                      settings.calendar === mode
                        ? 'border-crimson-500 bg-crimson-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold">
                        {mode === 'BS' ? 'BS (विक्रम संवत्)' : 'AD (Gregorian)'}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {mode === 'BS'
                          ? 'Nepali calendar & BS cycle'
                          : 'International dates'}
                      </p>
                    </div>
                    {settings.calendar === mode && (
                      <Check className="w-4 h-4 text-crimson-500" />
                    )}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {settings.calendar === 'BS'
                        ? 'BS Salary Cycle Start Day (१–३२ गते)'
                        : 'AD Salary Cycle Start Day (1–31)'}
                    </label>
                    {settings.calendar === 'BS' && (
                      <button
                        type="button"
                        onClick={() => setShowBsCyclePicker((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-crimson-600 dark:text-crimson-400 hover:underline"
                      >
                        <Calendar className="w-3 h-3" />
                        <span>
                          {showBsCyclePicker
                            ? 'Hide BS Calendar'
                            : 'Pick on BS Calendar'}
                        </span>
                      </button>
                    )}
                  </div>
                  <select
                    value={displayedCycleDay}
                    onChange={(e) =>
                      onUpdateSettings({ salaryCycleDay: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    {Array.from({ length: maxCycleDays }, (_, i) => i + 1).map(
                      (d) => (
                        <option key={d} value={d}>
                          {settings.calendar === 'BS'
                            ? `Day ${d} (${toDevanagariDigits(d)} गते)`
                            : `Day ${d}`}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Monthly Budget Limit ({currencyMeta.symbol})
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={settings.monthlyBudgetLimit}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      onUpdateSettings({
                        monthlyBudgetLimit:
                          Number.isFinite(val) && val >= 0
                            ? roundForCurrency(val, settings.currency)
                            : 0,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              {/* Live Current Cycle Preview */}
              <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  Current {settings.calendar} Cycle Preview:
                </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {activeCyclePreviewLabel} ({activeCyclePreview.totalDays} days)
                </span>
              </div>

              {/* Inline BS Calendar Day Picker for Salary Cycle */}
              {settings.calendar === 'BS' && showBsCyclePicker && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-white">
                      {todayBs.monthNameEn} {todayBs.year} • {todayBs.monthNameNp}{' '}
                      {toDevanagariDigits(todayBs.year)}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Tap a BS gate (गते) to start your cycle
                    </span>
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400">
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(
                      (wd, idx) => (
                        <div
                          key={wd}
                          className={idx === 6 ? 'text-rose-500' : undefined}
                        >
                          {wd}
                        </div>
                      )
                    )}
                  </div>

                  <div className="grid grid-cols-7 gap-1">
                    {Array.from({ length: bsFirstWeekday }).map((_, i) => (
                      <div key={`cycle-empty-${i}`} className="h-9" />
                    ))}
                    {Array.from({ length: bsDaysThisMonth }, (_, i) => i + 1).map(
                      (d) => {
                        const selected = displayedCycleDay === d;
                        const isToday = todayBs.day === d;
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => {
                              onUpdateSettings({ salaryCycleDay: d });
                            }}
                            className={`h-9 rounded-xl flex flex-col items-center justify-center leading-none border transition ${
                              selected
                                ? 'bg-crimson-600 text-white border-crimson-600 shadow-sm'
                                : isToday
                                ? 'bg-crimson-500/10 text-crimson-600 dark:text-crimson-400 border-crimson-500/40'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-crimson-400'
                            }`}
                          >
                            <span className="text-xs font-bold">{d}</span>
                            <span
                              className={`text-[9px] mt-0.5 ${
                                selected ? 'text-white/85' : 'text-slate-400'
                              }`}
                            >
                              {toDevanagariDigits(d)}
                            </span>
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>
              )}

              {/* Optional Header Quick Switchers */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <span className="text-xs font-bold text-slate-800 dark:text-white block">
                      Show Currency & Calendar quick-switchers in Top Header
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Off by default for a clean daily header. Turn on if you switch often.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.showHeaderQuickSwitchers}
                    onChange={(e) =>
                      onUpdateSettings({
                        showHeaderQuickSwitchers: e.target.checked,
                      })
                    }
                    className="w-4 h-4 rounded text-crimson-600 focus:ring-crimson-500"
                  />
                </label>

                {settings.showHeaderQuickSwitchers && (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {(['NPR', 'KRW', 'GBP'] as CurrencyCode[]).map((code) => {
                      const meta = CURRENCIES[code];
                      const checked = settings.visibleCurrencies.includes(code);
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => toggleCurrencyVisibility(code)}
                          className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-between transition ${
                            checked
                              ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-slate-800 text-slate-400'
                          }`}
                        >
                          <span>
                            {meta.symbol} {code}
                          </span>
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* SECOND CARD: Understated Currency & Optional Exchange Rates */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                    Currency
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Switching converts balances, budgets, and entries automatically.
                  </p>
                </div>

                <div
                  className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700"
                  role="group"
                  aria-label="Primary Currency"
                >
                  {(['NPR', 'KRW', 'GBP'] as CurrencyCode[]).map((code) => {
                    const meta = CURRENCIES[code];
                    const active = settings.currency === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => onCurrencyChange(code)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                          active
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

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowExchangeRates((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition"
                >
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      showExchangeRates ? 'rotate-180' : ''
                    }`}
                  />
                  <span>Custom exchange rates</span>
                  {ratesSavedNote && (
                    <span className="ml-1 font-bold text-emerald-500">
                      Updated!
                    </span>
                  )}
                </button>

                {showExchangeRates && (
                  <form
                    onSubmit={handleSaveRates}
                    className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                  >
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        1 KRW (₩) in NPR (रु)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0.0001"
                        value={krwRateInput}
                        onChange={(e) => setKrwRateInput(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        1 GBP (£) in NPR (रु)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0.01"
                        value={gbpRateInput}
                        onChange={(e) => setGbpRateInput(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <div className="flex items-end gap-2">
                      <button
                        type="submit"
                        className="flex-1 py-1.5 px-3 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-700 text-white hover:opacity-90"
                      >
                        Save Rates
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setKrwRateInput(String(DEFAULT_RATES_TO_NPR.KRW));
                          setGbpRateInput(String(DEFAULT_RATES_TO_NPR.GBP));
                          onUpdateExchangeRates({ ...DEFAULT_RATES_TO_NPR });
                          setRatesSavedNote(true);
                          setTimeout(() => setRatesSavedNote(false), 2000);
                        }}
                        className="py-1.5 px-3 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        title="Reset to default rates"
                      >
                        Reset
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB 2: Profile & Look */}
      {activeTab === 'profile' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Your Name (Greeting on Header)
              </label>
              <input
                type="text"
                value={settings.profileName}
                onChange={(e) => onUpdateSettings({ profileName: e.target.value })}
                placeholder="e.g., Krish"
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Personal Motto
              </label>
              <input
                type="text"
                value={settings.personalMotto}
                onChange={(e) =>
                  onUpdateSettings({ personalMotto: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>

          {/* Theme Mode */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Theme Mode
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(['light', 'dark'] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: mode })}
                  className={`p-3 rounded-xl border flex items-center justify-between transition ${
                    settings.theme === mode
                      ? 'border-crimson-500 bg-crimson-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    {mode === 'light' ? (
                      <Sun className="w-4 h-4 text-amber-500" />
                    ) : (
                      <Moon className="w-4 h-4 text-indigo-400" />
                    )}
                    <span className="capitalize">{mode} Mode</span>
                  </div>
                  {settings.theme === mode && (
                    <Check className="w-4 h-4 text-crimson-500" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Accent Color */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-crimson-500" />
              <span>Accent Color Theme</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(Object.keys(ACCENT_THEMES) as AccentColor[]).map((key) => {
                const theme = ACCENT_THEMES[key];
                const selected = settings.accentColor === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onUpdateSettings({ accentColor: key })}
                    className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition ${
                      selected
                        ? 'border-crimson-500 bg-crimson-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`w-4 h-4 rounded-full ${theme.swatchClass}`} />
                      <span className="text-xs font-semibold">{theme.label}</span>
                    </div>
                    {selected && <Check className="w-3.5 h-3.5 text-crimson-500" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Milestone Countdown */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-white">
                Milestone Countdown Banner
              </span>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.countdown.enabled}
                  onChange={(e) =>
                    onUpdateSettings({
                      countdown: {
                        ...settings.countdown,
                        enabled: e.target.checked,
                      },
                    })
                  }
                  className="rounded text-crimson-600"
                />
                <span>Enabled</span>
              </label>
            </div>

            {settings.countdown.enabled && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Emoji
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={settings.countdown.emoji}
                    onChange={(e) =>
                      onUpdateSettings({
                        countdown: { ...settings.countdown, emoji: e.target.value },
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-lg text-xs text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Milestone Title
                  </label>
                  <input
                    type="text"
                    value={settings.countdown.title}
                    onChange={(e) =>
                      onUpdateSettings({
                        countdown: { ...settings.countdown, title: e.target.value },
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Target ({formatCalendarDate(settings.countdown.targetDate, settings.calendar)})
                  </label>
                  <CalendarDateInput
                    calendar={settings.calendar}
                    value={settings.countdown.targetDate}
                    onChange={(isoDate) =>
                      onUpdateSettings({
                        countdown: {
                          ...settings.countdown,
                          targetDate: isoDate,
                        },
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Dashboard Widgets & Wallet-Linked 1-Tap Shortcuts */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <LayoutGrid className="w-4 h-4 text-crimson-500" />
              <span>Dashboard Layout Toggles</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Show or hide widgets on your home screen to keep it as clean or rich as you like.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {(
                [
                  { key: 'showCountdown', label: 'Milestone Countdown Banner' },
                  { key: 'showQuickShortcuts', label: '1-Tap Quick-Spend Shortcuts' },
                  { key: 'showScratchpad', label: 'Quick Scratchpad Widget' },
                  { key: 'showDailyCheckIn', label: 'No-Spend Streak & Daily Check-In' },
                ] as const
              ).map((item) => {
                const checked = settings.dashboardWidgets[item.key];
                return (
                  <label
                    key={item.key}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 cursor-pointer text-xs font-semibold"
                  >
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        onUpdateSettings({
                          dashboardWidgets: {
                            ...settings.dashboardWidgets,
                            [item.key]: e.target.checked,
                          },
                        })
                      }
                      className="w-4 h-4 rounded text-crimson-600 focus:ring-crimson-500"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-500" />
                <span>1-Tap Quick Shortcuts (Wallet-Linked)</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Optionally link each shortcut to a wallet so tapping it automatically updates that account balance.
              </p>
            </div>

            <form
              onSubmit={handleAddShortcut}
              className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
            >
              <input
                type="text"
                maxLength={4}
                value={qsEmoji}
                onChange={(e) => setQsEmoji(e.target.value)}
                placeholder="☕"
                className="px-2.5 py-2 rounded-xl text-xs text-center bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
              <input
                type="text"
                required
                value={qsLabel}
                onChange={(e) => setQsLabel(e.target.value)}
                placeholder="Label (e.g., Chiya)"
                className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                required
                value={qsAmount}
                onChange={(e) => setQsAmount(e.target.value)}
                placeholder={`Amount (${currencyMeta.symbol})`}
                className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
              <select
                value={qsCategory}
                onChange={(e) => setQsCategory(e.target.value)}
                className="px-2.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                {allCategories.map((cat) => (
                  <option key={cat.name} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>

              <select
                value={qsType}
                onChange={(e) =>
                  setQsType(e.target.value as 'expense' | 'income')
                }
                className="px-2.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>

              <select
                value={qsAccountId}
                onChange={(e) => setQsAccountId(e.target.value)}
                className="sm:col-span-2 px-2.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <option value="">Default Wallet: Cash Flow Only</option>
                {savingsAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    Deduct/Add: {acc.name}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>Add Shortcut</span>
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {settings.quickShortcuts.map((qs) => {
                const linkedAcc = qs.accountId
                  ? savingsAccounts.find((a) => a.id === qs.accountId)
                  : undefined;
                return (
                  <div
                    key={qs.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-lg">{qs.emoji}</span>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          {qs.label}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {qs.category} • {currencyMeta.symbol} {qs.amount}
                          {linkedAcc ? ` • ${linkedAcc.name}` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveShortcut(qs.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-500"
                      title="Remove shortcut"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Privacy & PIN */}
      {activeTab === 'security' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-crimson-500/10 text-crimson-500 flex items-center justify-center shrink-0">
                  {settings.privacyMode ? (
                    <EyeOff className="w-5 h-5" />
                  ) : (
                    <Eye className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Privacy Mode (Hide All Money Amounts)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Replaces all monetary figures with •••• until toggled back on.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ privacyMode: !settings.privacyMode })
                }
                className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition ${
                  settings.privacyMode
                    ? 'bg-crimson-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {settings.privacyMode ? 'Hidden (On)' : 'Visible (Off)'}
              </button>
            </div>

            <label className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <span className="text-xs font-bold text-slate-800 dark:text-white block">
                  Auto-Privacy on App Open
                </span>
                <span className="text-[11px] text-slate-400">
                  Always start with amounts blurred (••••) whenever you launch Mero Khata in public.
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.autoPrivacyOnLaunch}
                onChange={(e) =>
                  onUpdateSettings({ autoPrivacyOnLaunch: e.target.checked })
                }
                className="w-4 h-4 rounded text-crimson-600 focus:ring-crimson-500"
              />
            </label>
          </div>

          <form
            onSubmit={handleSavePin}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-crimson-500" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  4-Digit App PIN Lock
                </h3>
              </div>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                  settings.pinHash
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                }`}
              >
                {settings.pinHash ? 'PIN Active' : 'Not Set'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {settings.pinHash && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Current PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={currentPin}
                    onChange={(e) =>
                      setCurrentPin(e.target.value.replace(/\D/g, ''))
                    }
                    placeholder="••••"
                    className="w-full px-3 py-2 rounded-lg text-xs font-bold tracking-widest bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  New 4-Digit PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={newPin}
                  onChange={(e) =>
                    setNewPin(e.target.value.replace(/\D/g, ''))
                  }
                  placeholder="4 digits"
                  className="w-full px-3 py-2 rounded-lg text-xs font-bold tracking-widest bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Confirm PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={confirmPin}
                  onChange={(e) =>
                    setConfirmPin(e.target.value.replace(/\D/g, ''))
                  }
                  placeholder="Repeat 4 digits"
                  className="w-full px-3 py-2 rounded-lg text-xs font-bold tracking-widest bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>

            {pinMessage && (
              <p
                className={`text-xs font-semibold ${
                  pinMessage.type === 'success'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-500'
                }`}
              >
                {pinMessage.text}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-bold bg-crimson-600 hover:bg-crimson-700 text-white transition"
              >
                {settings.pinHash ? 'Update PIN' : 'Enable 4-Digit PIN'}
              </button>
              {settings.pinHash && (
                <button
                  type="button"
                  onClick={handleRemovePin}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition"
                >
                  Remove PIN Lock
                </button>
              )}
            </div>
          </form>

          {/* Device-Only Gemini AI Key for Smart Add */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Gemini AI Smart Add Key (Device-Only)
                </h3>
              </div>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                  hasSavedGeminiKey
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                }`}
              >
                {hasSavedGeminiKey ? 'Gemini AI Active' : 'Offline Parser Only'}
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Saved only in this device&apos;s browser storage so Smart Add works with Gemini directly on GitHub Pages & mobile. Never pushed to GitHub and never included in JSON backups.
            </p>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type={showGeminiKey ? 'text' : 'password'}
                  value={geminiKeyInput}
                  onChange={(e) => setGeminiKeyInput(e.target.value)}
                  placeholder="Paste your Gemini API key..."
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full pl-3 pr-9 py-2 rounded-xl text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
                <button
                  type="button"
                  onClick={() => setShowGeminiKey((p) => !p)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label={showGeminiKey ? 'Hide key' : 'Show key'}
                >
                  {showGeminiKey ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {geminiMessage && (
              <p
                className={`text-xs font-semibold ${
                  geminiMessage.type === 'success'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-500'
                }`}
              >
                {geminiMessage.text}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const trimmed = geminiKeyInput.trim();
                  setDeviceGeminiKey(trimmed);
                  setHasSavedGeminiKey(Boolean(trimmed));
                  setGeminiMessage({
                    type: trimmed ? 'success' : 'error',
                    text: trimmed
                      ? 'Gemini API key saved privately on this device.'
                      : 'Please paste a valid key first.',
                  });
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-crimson-600 hover:bg-crimson-700 text-white transition"
              >
                Save Key
              </button>

              <button
                type="button"
                disabled={isTestingGemini}
                onClick={async () => {
                  setIsTestingGemini(true);
                  setGeminiMessage(null);
                  const res = await testGeminiApiKey(geminiKeyInput);
                  setGeminiMessage({
                    type: res.ok ? 'success' : 'error',
                    text: res.message,
                  });
                  setIsTestingGemini(false);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-700 text-white hover:opacity-90 disabled:opacity-50 transition"
              >
                {isTestingGemini ? 'Testing...' : 'Test Connection'}
              </button>

              {hasSavedGeminiKey && (
                <button
                  type="button"
                  onClick={() => {
                    setDeviceGeminiKey('');
                    setGeminiKeyInput('');
                    setHasSavedGeminiKey(false);
                    setGeminiMessage({
                      type: 'success',
                      text: 'Device Gemini key cleared. Using offline parser.',
                    });
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition"
                >
                  Clear Key
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: Categories & Data */}
      {activeTab === 'data' && (
        <div className="space-y-5">
          {/* Custom Categories */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-crimson-500" />
              <span>Custom Personal Categories</span>
            </h3>
            <form
              onSubmit={handleAddCustomCategory}
              className="grid grid-cols-1 sm:grid-cols-5 gap-2"
            >
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Category name (e.g., Gym)"
                className="sm:col-span-2 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
              <input
                type="text"
                value={catNepali}
                onChange={(e) => setCatNepali(e.target.value)}
                placeholder="Nepali label (optional)"
                className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              />
              <select
                value={catType}
                onChange={(e) =>
                  setCatType(e.target.value as 'expense' | 'income' | 'both')
                }
                className="px-2.5 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
                <option value="both">Both</option>
              </select>
              <button
                type="submit"
                className="px-3 py-2 rounded-xl text-xs font-bold bg-crimson-600 hover:bg-crimson-700 text-white inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-slate-400 mr-1">Color:</span>
              {CATEGORY_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setCatColor(hex)}
                  className={`w-5 h-5 rounded-full transition ${
                    catColor === hex ? 'ring-2 ring-offset-2 ring-crimson-500' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                  aria-label={`Select color ${hex}`}
                />
              ))}
            </div>

            {settings.customCategories.length === 0 ? (
              <p className="text-xs text-slate-400 italic">
                No custom categories added yet. Built-in categories remain available.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {settings.customCategories.map((c) => (
                  <div
                    key={c.id}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: c.color }}
                    />
                    <span>{c.name}</span>
                    <span className="text-[10px] text-slate-400 uppercase">
                      ({c.type})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomCategory(c.id)}
                      className="text-slate-400 hover:text-rose-500"
                      title="Delete custom category"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Data Protection & Safety Vault + Backup, CSV Export & Workspace Reset */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>Data Protection, Backups & Safety Vault</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  App updates never erase your data. Primary storage is mirrored to IndexedDB with automatic version migrations and local checkpoints.
                </p>
              </div>
              {(() => {
                if (!settings.lastBackupAt) {
                  return (
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                      Never backed up yet
                    </span>
                  );
                }
                const daysAgo = Math.max(
                  0,
                  diffDaysMidnight(settings.lastBackupAt, toISODate())
                );
                const fresh = daysAgo <= 7;
                return (
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                      fresh
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25'
                    }`}
                  >
                    Last backed up:{' '}
                    {formatCalendarDate(settings.lastBackupAt, settings.calendar)}{' '}
                    ({daysAgo === 0 ? 'Today' : `${daysAgo}d ago`})
                  </span>
                );
              })()}
            </div>

            {/* Vault Health Pills */}
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                <Check className="w-3 h-3" />
                Update-Safe Schema v{storageHealth?.schemaVersion ?? 2}
              </span>
              {storageHealth?.idbAvailable && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20">
                  <HardDrive className="w-3 h-3" />
                  IndexedDB Mirror Active
                </span>
              )}
              {storageHealth && (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold border ${
                    storageHealth.persisted
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                      : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20'
                  }`}
                  title="Install / Add to Home Screen on mobile for persistent storage"
                >
                  {storageHealth.persisted
                    ? 'Persistent Storage: Active'
                    : 'Standard Storage (Add to Home Screen for persistence)'}
                </span>
              )}
              {typeof storageHealth?.usageBytes === 'number' && (
                <span className="px-2.5 py-1 rounded-full font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  Used: {Math.max(1, Math.round(storageHealth.usageBytes / 1024))} KB
                </span>
              )}
            </div>

            {/* Quarantined Corrupt Data Alert (only if triggered) */}
            {storageHealth?.hasQuarantinedData && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-start gap-2 text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                  <div>
                    <p className="font-bold">Quarantined Browser Data Found</p>
                    <p className="opacity-90">
                      Earlier unreadable browser storage was preserved here safely instead of overwritten.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onDownloadQuarantinedRaw}
                    className="px-3 py-1.5 rounded-lg font-bold bg-amber-600 text-white hover:bg-amber-700 transition"
                  >
                    Download Raw
                  </button>
                  <button
                    type="button"
                    onClick={onClearQuarantinedRaw}
                    className="px-2.5 py-1.5 rounded-lg font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* Quick Backup & Restore Actions */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-700 text-white hover:opacity-90 transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Backup JSON</span>
              </button>

              <button
                type="button"
                onClick={handleCopyBackupClick}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 transition"
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                <span>Copy Backup</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileRestore}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 transition"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Restore JSON</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPasteRestore((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 transition"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Paste Backup</span>
              </button>

              <button
                type="button"
                onClick={handleExportAllCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export All CSV ({allTransactions.length})</span>
              </button>

              <button
                type="button"
                onClick={onRerunOnboarding}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-crimson-500/10 text-crimson-600 dark:text-crimson-400 border border-crimson-500/25 hover:bg-crimson-500/20 transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Re-run Welcome Setup</span>
              </button>
            </div>

            {showPasteRestore && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Paste Mero Khata JSON Backup
                </label>
                <textarea
                  rows={4}
                  value={pastedJson}
                  onChange={(e) => setPastedJson(e.target.value)}
                  placeholder='{"app":"mero-khata",...}'
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePasteRestore}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-crimson-600 hover:bg-crimson-700 text-white"
                  >
                    Restore Pasted JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPasteRestore(false);
                      setPastedJson('');
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-slate-700"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {dataMessage && (
              <p
                className={`text-xs font-semibold ${
                  dataMessage.type === 'success'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-500'
                }`}
              >
                {dataMessage.text}
              </p>
            )}

            {/* Local Safety Snapshots (Auto-Checkpoints) */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowSnapshots((prev) => !prev)}
                  className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5"
                >
                  <History className="w-4 h-4 text-crimson-500" />
                  <span>
                    Local Safety Snapshots ({autoSnapshots.length}/5)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCreateCheckpoint();
                    setDataMessage({
                      type: 'success',
                      text: 'Saved a manual restore checkpoint.',
                    });
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-crimson-600 hover:bg-crimson-700 text-white transition"
                >
                  <Plus className="w-3 h-3" />
                  <span>Save Checkpoint</span>
                </button>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Saved automatically before schema updates, restores, resets, and daily. Device Gemini API keys are never stored inside snapshots or backups.
              </p>

              {showSnapshots && (
                <div className="space-y-2">
                  {autoSnapshots.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">
                      No local snapshots saved yet. Click "Save Checkpoint" or complete setup to create one automatically.
                    </p>
                  ) : (
                    autoSnapshots.map((snap) => (
                      <div
                        key={snap.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                            {snap.label}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {snap.createdAt.slice(0, 16).replace('T', ' ')} •{' '}
                            {snap.txCount} entries • {snap.currency}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onRestoreSnapshot(snap);
                              setDataMessage({
                                type: 'success',
                                text: `Restored "${snap.label}" safely.`,
                              });
                            }}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-crimson-500/10 text-crimson-600 dark:text-crimson-400 hover:bg-crimson-500/20 transition"
                          >
                            Restore
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSnapshot(snap.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 transition"
                            title="Delete snapshot"
                            aria-label="Delete snapshot"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-rose-500/5 border border-rose-500/25 space-y-2.5">
              <h4 className="text-xs font-bold text-rose-700 dark:text-rose-300">
                Start Fresh (Clear All Data)
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Wipes transactions, wallets, goals, future costs, and notes while preserving your profile, PIN, and theme.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {!confirmFresh ? (
                  <button
                    type="button"
                    onClick={() => setConfirmFresh(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Start Fresh (Clear All)</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onStartFresh();
                        setConfirmFresh(false);
                        setDataMessage({
                          type: 'success',
                          text: 'Workspace cleared! Ready for your personal data.',
                        });
                      }}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-rose-600 text-white"
                    >
                      Yes, Wipe All Data
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmFresh(false)}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-slate-700"
                    >
                      Cancel
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onResetDemoData();
                    setDataMessage({
                      type: 'success',
                      text: 'Loaded sample demo data.',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-crimson-600"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Load Sample Demo Data</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
