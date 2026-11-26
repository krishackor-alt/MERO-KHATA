import React, { useRef, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Palette,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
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
  CurrencyCode,
  CustomCategory,
  MeroKhataBackup,
  QuickShortcut,
} from '../types';
import { formatCalendarDate } from '../utils/calendar';
import {
  ACCENT_THEMES,
  CURRENCIES,
  getAllCategories,
  roundForCurrency,
} from '../utils/currency';
import { hashPin, verifyPin } from '../utils/security';

interface SettingsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  onClose: () => void;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onCurrencyChange: (newCurrency: CurrencyCode) => void;
  onExportBackup: () => void;
  onRestoreBackup: (backup: MeroKhataBackup) => void;
  onStartFresh: () => void;
  onResetDemoData: () => void;
}

type SettingsTab = 'profile' | 'security' | 'customize' | 'data';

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

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  onClose,
  onUpdateSettings,
  onCurrencyChange,
  onExportBackup,
  onRestoreBackup,
  onStartFresh,
  onResetDemoData,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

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

  // Data confirmation state
  const [confirmFresh, setConfirmFresh] = useState(false);
  const [dataMessage, setDataMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const currencyMeta = CURRENCIES[settings.currency];
  const allCategories = getAllCategories(settings.customCategories);

  const toggleCurrencyVisibility = (code: CurrencyCode) => {
    const currentlyVisible = settings.visibleCurrencies.includes(code);
    if (currentlyVisible) {
      if (settings.visibleCurrencies.length <= 1) return; // keep at least 1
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
      text: settings.pinHash ? 'PIN updated successfully!' : '4-digit PIN lock enabled!',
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
    };

    onUpdateSettings({
      quickShortcuts: [...settings.quickShortcuts, newShortcut],
    });
    setQsLabel('');
    setQsAmount('');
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
        const parsed = JSON.parse(raw) as MeroKhataBackup;
        if (
          !parsed ||
          !Array.isArray(parsed.transactions) ||
          !Array.isArray(parsed.creditLedger) ||
          !parsed.settings
        ) {
          throw new Error('Invalid Mero Khata JSON backup format.');
        }
        onRestoreBackup(parsed);
        setDataMessage({
          type: 'success',
          text: `Restored ${parsed.transactions.length} transactions successfully.`,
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/70">
          <div>
            <h2
              id="settings-modal-title"
              className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2"
            >
              <Sparkles className="w-5 h-5 text-crimson-500" />
              <span>Personalize Mero Khata (सेटिङ्स)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tailor your profile, accent colors, privacy lock, custom categories & shortcuts.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'profile', label: 'Profile & Look', icon: <User className="w-3.5 h-3.5" /> },
              { id: 'security', label: 'Privacy & PIN', icon: <Shield className="w-3.5 h-3.5" /> },
              { id: 'customize', label: 'Categories & Shortcuts', icon: <Tag className="w-3.5 h-3.5" /> },
              { id: 'data', label: 'Data & Fresh Start', icon: <RotateCcw className="w-3.5 h-3.5" /> },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2 rounded-t-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 border-b-2 transition ${
                activeTab === tab.id
                  ? 'border-crimson-600 text-crimson-600 dark:text-crimson-400 bg-crimson-500/5'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {activeTab === 'profile' && (
            <div className="space-y-5">
              {/* Name & Motto */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Your Name (Greeting on Header)
                  </label>
                  <input
                    type="text"
                    value={settings.profileName}
                    onChange={(e) => onUpdateSettings({ profileName: e.target.value })}
                    placeholder="e.g., Krish (or leave blank)"
                    className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Personal Motto / Note
                  </label>
                  <input
                    type="text"
                    value={settings.personalMotto}
                    onChange={(e) => onUpdateSettings({ personalMotto: e.target.value })}
                    placeholder="Track mindfully, save consistently"
                    className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Accent Color Picker */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Palette className="w-4 h-4 text-crimson-500" />
                  <span>Personal Accent Color Theme</span>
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
                            ? 'border-crimson-500 bg-crimson-500/10 text-slate-900 dark:text-white'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-4 h-4 rounded-full ${theme.swatchClass}`}
                          />
                          <span className="text-xs font-semibold">{theme.label}</span>
                        </div>
                        {selected && <Check className="w-3.5 h-3.5 text-crimson-500" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Visible Currencies (declutter header) */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Currencies Shown in Top Bar (Select at least 1)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['NPR', 'KRW', 'GBP'] as CurrencyCode[]).map((code) => {
                    const meta = CURRENCIES[code];
                    const checked = settings.visibleCurrencies.includes(code);
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => toggleCurrencyVisibility(code)}
                        className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-between transition ${
                          checked
                            ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-400'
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
                <p className="text-[11px] text-slate-400">
                  Hide currencies you don&apos;t use daily to keep your header clean without removing conversion support.
                </p>
              </div>

              {/* Personal Countdown Banner */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-white">
                    Dashboard Milestone Countdown Banner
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
                      className="rounded text-crimson-600 focus:ring-crimson-500"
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
                            countdown: {
                              ...settings.countdown,
                              emoji: e.target.value,
                            },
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
                            countdown: {
                              ...settings.countdown,
                              title: e.target.value,
                            },
                          })
                        }
                        placeholder="e.g., Trip Home / Exam / Payday"
                        className="w-full px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Target ({formatCalendarDate(settings.countdown.targetDate, settings.calendar)})
                      </label>
                      <input
                        type="date"
                        value={settings.countdown.targetDate}
                        onChange={(e) =>
                          onUpdateSettings({
                            countdown: {
                              ...settings.countdown,
                              targetDate: e.target.value,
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

          {activeTab === 'security' && (
            <div className="space-y-5">
              {/* Privacy Blur Toggle */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4">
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
                      Replaces all rupee/won/pound figures across the app with •••• when someone is nearby. You can also toggle this quickly from the top header.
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

              {/* 4-Digit PIN Lock */}
              <form
                onSubmit={handleSavePin}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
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
                        className="w-full px-3 py-2 rounded-lg text-xs font-bold tracking-widest bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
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
                      className="w-full px-3 py-2 rounded-lg text-xs font-bold tracking-widest bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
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
                      className="w-full px-3 py-2 rounded-lg text-xs font-bold tracking-widest bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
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
            </div>
          )}

          {activeTab === 'customize' && (
            <div className="space-y-6">
              {/* Custom Categories */}
              <div className="space-y-3">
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

              {/* 1-Tap Quick Shortcuts */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-amber-500" />
                  <span>1-Tap Dashboard Quick Shortcuts</span>
                </h3>
                <form
                  onSubmit={handleAddShortcut}
                  className="grid grid-cols-2 sm:grid-cols-6 gap-2"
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
                    placeholder="Label (e.g., Tea)"
                    className="sm:col-span-2 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={qsAmount}
                    onChange={(e) => setQsAmount(e.target.value)}
                    placeholder={`Amt (${currencyMeta.symbol})`}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                  <select
                    value={qsCategory}
                    onChange={(e) => setQsCategory(e.target.value)}
                    className="px-2 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    {allCategories.map((cat) => (
                      <option key={cat.name} value={cat.name}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-1">
                    <select
                      value={qsType}
                      onChange={(e) =>
                        setQsType(e.target.value as 'expense' | 'income')
                      }
                      className="px-1.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    >
                      <option value="expense">Exp</option>
                      <option value="income">Inc</option>
                    </select>
                    <button
                      type="submit"
                      className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white"
                      title="Add Quick Shortcut"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </form>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {settings.quickShortcuts.map((qs) => (
                    <div
                      key={qs.id}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-base">{qs.emoji}</span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white truncate">
                            {qs.label}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {qs.category} • {qs.type} • {currencyMeta.symbol}{' '}
                            {qs.amount}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveShortcut(qs.id)}
                        className="p-1 text-slate-400 hover:text-rose-500"
                        title="Remove shortcut"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'data' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Backup & Restore All Personal Data
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Includes transactions, credit ledger, savings accounts, goals, future costs, recurring bills, wishlist, notes, checklists, and daily journal check-ins.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onExportBackup}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-700 text-white hover:opacity-90 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Full JSON</span>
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 transition"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Restore JSON</span>
                  </button>
                </div>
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
              </div>

              {/* Start Fresh (Clean Blank Workspace) */}
              <div className="p-4 rounded-xl bg-rose-500/5 border border-rose-500/25 space-y-2.5">
                <h3 className="text-sm font-bold text-rose-700 dark:text-rose-300">
                  Start Fresh (Clean Blank Khata)
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Clear all sample demo transactions, wallets, notes, and goals so you can start tracking your real personal life from zero — while keeping your profile name, PIN, theme, and custom shortcuts.
                </p>
                {!confirmFresh ? (
                  <button
                    type="button"
                    onClick={() => setConfirmFresh(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Start Fresh (Wipe Sample Data)</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                      Are you sure? Export a backup first if needed.
                    </span>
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
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              <div className="flex justify-between items-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onResetDemoData();
                    setDataMessage({
                      type: 'success',
                      text: 'Restored default sample data.',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-crimson-600 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Sample Demo Data</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end bg-slate-50/70 dark:bg-slate-900/70">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-bold bg-crimson-600 hover:bg-crimson-700 text-white transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
