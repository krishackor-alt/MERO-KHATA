import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Cpu,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  AppSettings,
  CreditItem,
  CreditTerm,
  SavingsAccount,
  SmartBatchEntry,
  TransactionType,
} from '../types';
import { CURRENCIES, CURRENCY_PRESETS, formatCurrency, getAllCategories, roundForCurrency } from '../utils/currency';
import { addDaysMidnight, formatCalendarDate, toISODate } from '../utils/calendar';
import { getDeviceGeminiKey } from '../utils/security';
import { parseSmartBatch } from '../utils/smartParser';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface WindowWithSpeech extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

interface SmartQuickLogBarProps {
  settings: AppSettings;
  savingsAccounts: SavingsAccount[];
  creditLedger: CreditItem[];
  onCommitBatch: (entries: SmartBatchEntry[]) => number;
  onUndoLastBatch?: () => void;
  hasBatchUndo?: boolean;
  onOpenSettings?: () => void;
  onAfterSave?: () => void;
  quickShortcutsSlot?: React.ReactNode;
  compact?: boolean;
}

type EntryModeOption =
  | 'expense'
  | 'income'
  | 'credit-payable'
  | 'credit-receivable'
  | 'credit-settlement';

export const SmartQuickLogBar: React.FC<SmartQuickLogBarProps> = ({
  settings,
  savingsAccounts,
  creditLedger,
  onCommitBatch,
  onUndoLastBatch,
  hasBatchUndo = false,
  onOpenSettings,
  onAfterSave,
  quickShortcutsSlot,
  compact = false,
}) => {
  const {
    currency,
    calendar,
    exchangeRatesToNPR,
    customCategories,
    privacyMode,
  } = settings;
  const preset = CURRENCY_PRESETS[currency];
  const currencyMeta = CURRENCIES[currency];
  const allCategoryNames = useMemo(
    () => getAllCategories(customCategories).map((c) => c.name),
    [customCategories]
  );

  const openCredits = useMemo(
    () =>
      creditLedger
        .filter((c) => c.status !== 'settled' && c.paidAmount < c.totalAmount)
        .map((c) => ({
          id: c.id,
          partyName: c.partyName,
          direction: c.direction,
          remaining: Math.max(0, c.totalAmount - c.paidAmount),
        })),
    [creditLedger]
  );

  const [prompt, setPrompt] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parseSource, setParseSource] = useState<
    'gemini-api' | 'client-fallback' | null
  >(null);
  const [entries, setEntries] = useState<SmartBatchEntry[]>([]);
  const [showExamples, setShowExamples] = useState<boolean>(compact);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<{ count: number } | null>(null);

  // Voice-to-text state
  const speechSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const w = window as WindowWithSpeech;
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }, []);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const hasDeviceKey = Boolean(getDeviceGeminiKey());

  const handleToggleVoice = () => {
    if (!speechSupported) return;
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    const w = window as WindowWithSpeech;
    const SpeechCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechCtor) return;

    try {
      const rec = new SpeechCtor();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = 'en-US';
      rec.onresult = (event) => {
        const lastIdx = event.results.length - 1;
        const transcript = event.results[lastIdx]?.[0]?.transcript?.trim();
        if (transcript) {
          setPrompt((prev) => (prev.trim() ? `${prev.trim()}, ${transcript}` : transcript));
        }
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleParse = async (overrideText?: string) => {
    const query = (overrideText ?? prompt).trim();
    if (!query) {
      setErrorMsg('Type or speak an expense sentence first.');
      return;
    }
    setErrorMsg(null);
    setSavedToast(null);
    setIsParsing(true);
    try {
      const result = await parseSmartBatch(
        query,
        currency,
        exchangeRatesToNPR,
        toISODate(),
        {
          deviceApiKey: getDeviceGeminiKey(),
          customCategories: customCategories.map((c) => c.name),
          savingsAccounts: savingsAccounts.map((a) => ({
            id: a.id,
            name: a.name,
          })),
          openCredits,
        }
      );
      setEntries(result.entries);
      setParseSource(result.source);
    } finally {
      setIsParsing(false);
    }
  };

  const updateEntry = (id: string, patch: Partial<SmartBatchEntry>) => {
    setEntries((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleModeChange = (entry: SmartBatchEntry, mode: EntryModeOption) => {
    if (mode === 'expense' || mode === 'income') {
      updateEntry(entry.id, {
        action: 'transaction',
        type: mode as TransactionType,
        creditDirection: undefined,
        creditTerm: undefined,
        matchedCreditId: undefined,
        category:
          mode === 'income' && entry.category === 'Udharo / Credit'
            ? 'Salary & Freelance'
            : mode === 'expense' && entry.category === 'Udharo / Credit'
            ? 'Others'
            : entry.category,
      });
    } else if (mode === 'credit-payable' || mode === 'credit-receivable') {
      const dir = mode === 'credit-receivable' ? 'receivable' : 'payable';
      const term: CreditTerm = entry.creditTerm || 'short-term';
      updateEntry(entry.id, {
        action: 'transaction',
        type: 'credit',
        creditDirection: dir,
        creditTerm: term,
        matchedCreditId: undefined,
        partyName:
          entry.partyName ||
          (dir === 'receivable' ? 'Friend / Contact' : 'Local Shop / Contact'),
        dueDate:
          entry.dueDate ||
          toISODate(
            addDaysMidnight(entry.date, term === 'long-term' ? 180 : 14)
          ),
        category: 'Udharo / Credit',
      });
    } else if (mode === 'credit-settlement') {
      const fallbackCredit =
        openCredits.find((c) => c.id === entry.matchedCreditId) || openCredits[0];
      updateEntry(entry.id, {
        action: 'credit-settlement',
        type: 'credit',
        matchedCreditId: fallbackCredit?.id,
        partyName: fallbackCredit?.partyName || entry.partyName,
        creditDirection: fallbackCredit?.direction || 'payable',
        category: 'Udharo / Credit',
      });
    }
  };

  const getEntryMode = (entry: SmartBatchEntry): EntryModeOption => {
    if (entry.action === 'credit-settlement') return 'credit-settlement';
    if (entry.type === 'credit') {
      return entry.creditDirection === 'receivable'
        ? 'credit-receivable'
        : 'credit-payable';
    }
    return entry.type === 'income' ? 'income' : 'expense';
  };

  const selectedEntries = entries.filter(
    (e) => e.selected && Number.isFinite(e.convertedAmount) && e.convertedAmount > 0
  );

  const handleCommitAll = () => {
    if (selectedEntries.length === 0) {
      setErrorMsg('Check at least one valid item with an amount greater than 0.');
      return;
    }
    const count = onCommitBatch(selectedEntries);
    if (count > 0) {
      setEntries([]);
      setPrompt('');
      setErrorMsg(null);
      setSavedToast({ count });
      onAfterSave?.();
    }
  };

  const containerClasses = compact
    ? 'space-y-3'
    : 'rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-md space-y-3 transition-all';

  return (
    <section aria-label="AI Quick Log" className={containerClasses}>
      {/* Sleek Compact Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-crimson-500 via-rose-500 to-amber-500 animate-gradientShift text-white flex items-center justify-center shadow-sm shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
              AI Quick-Log
            </h3>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                hasDeviceKey
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Cpu className="w-2.5 h-2.5" />
              <span>{hasDeviceKey ? 'Gemini AI' : 'Offline Smart'}</span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!compact && (
            <button
              type="button"
              onClick={() => setShowExamples((prev) => !prev)}
              className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-crimson-600 dark:hover:text-crimson-400 transition"
            >
              {showExamples ? 'Hide examples' : 'Examples'}
            </button>
          )}
          {!hasDeviceKey && onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="text-[11px] font-bold text-crimson-600 dark:text-crimson-400 hover:underline"
            >
              Add Gemini Key
            </button>
          )}
        </div>
      </div>

      {/* Natural Language Sentence Bar */}
      <div className="relative rounded-2xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 focus-within:border-crimson-500 focus-within:ring-2 focus-within:ring-crimson-500/20 transition p-2.5">
        <textarea
          rows={compact ? 2 : 1}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void handleParse();
            }
          }}
          placeholder={preset.smartPlaceholder}
          className="w-full bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none resize-none pr-1 min-h-[28px]"
        />

        <div className="flex items-center justify-between gap-2 pt-1.5 mt-1 border-t border-slate-200/70 dark:border-slate-800/80">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300">
              {currencyMeta.flag} {currency} ({currencyMeta.symbol})
            </span>
            <span className="hidden sm:inline">
              • Sentence → Expenses, Udharo & Loans
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {speechSupported && (
              <button
                type="button"
                onClick={handleToggleVoice}
                className={`p-1.5 sm:p-2 rounded-xl border text-xs font-bold transition ${
                  isListening
                    ? 'bg-crimson-600 text-white border-crimson-600 animate-micPulse'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-crimson-400 hover:text-crimson-600'
                }`}
                title={isListening ? 'Stop voice input' : 'Speak your expenses'}
                aria-label="Voice input"
              >
                {isListening ? (
                  <MicOff className="w-3.5 h-3.5" />
                ) : (
                  <Mic className="w-3.5 h-3.5" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleParse()}
              disabled={isParsing}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 sm:py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-crimson-600 to-crimson-700 hover:opacity-95 active:scale-95 text-white shadow-sm shadow-crimson-600/25 disabled:opacity-60 transition"
            >
              {isParsing ? (
                <>
                  <Wand2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Parsing...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Parse</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Currency-Aware Interactive Example Chips (expandable on Dashboard, always visible in Modal) */}
      {showExamples && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 animate-slideUp">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
            Try ({currency}):
          </span>
          {preset.smartExamples.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                setPrompt(ex);
                void handleParse(ex);
              }}
              className="text-[11px] px-2.5 py-1 rounded-full bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-crimson-400 hover:text-crimson-600 dark:hover:text-crimson-400 active:scale-95 whitespace-nowrap transition"
            >
              {ex}
            </button>
          ))}
        </div>
      )}

      {/* Optional Embedded 1-Tap Quick Spend Slot */}
      {quickShortcutsSlot && (
        <div className="pt-1 border-t border-slate-100 dark:border-slate-800/80">
          {quickShortcutsSlot}
        </div>
      )}

      {errorMsg && (
        <p className="text-xs font-semibold text-rose-500 animate-slideUp">
          {errorMsg}
        </p>
      )}

      {/* Celebratory Post-Save Toast with 1-Tap Undo */}
      {savedToast && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-200 animate-successPop">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="font-bold">
              Saved {savedToast.count}{' '}
              {savedToast.count === 1 ? 'entry' : 'entries'} to your Khata!
            </span>
          </div>
          {hasBatchUndo && onUndoLastBatch && (
            <button
              type="button"
              onClick={() => {
                onUndoLastBatch();
                setSavedToast(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold bg-white/80 dark:bg-slate-900/80 text-emerald-700 dark:text-emerald-300 hover:bg-white transition"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Undo</span>
            </button>
          )}
        </div>
      )}

      {/* Editable Batch Review Cards */}
      {entries.length > 0 && (
        <div className="space-y-2.5 pt-1 animate-slideUp">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
              <span>
                Detected {entries.length}{' '}
                {entries.length === 1 ? 'Entry' : 'Entries'}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  parseSource === 'gemini-api'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {parseSource === 'gemini-api' ? 'Gemini AI' : 'Offline Smart'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setEntries([])}
              className="text-[11px] font-semibold text-slate-400 hover:text-rose-500"
            >
              Clear Preview
            </button>
          </div>

          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-0.5">
            {entries.map((entry, idx) => {
              const mode = getEntryMode(entry);
              return (
                <div
                  key={entry.id}
                  style={{ animationDelay: `${idx * 45}ms` }}
                  className={`rounded-xl border p-3 space-y-2.5 transition animate-slideUp ${
                    entry.selected
                      ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 shadow-sm'
                      : 'bg-slate-100/60 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800 opacity-60'
                  }`}
                >
                  {/* Card Row 1: Checkbox + Mode Selector + Amount + Delete */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateEntry(entry.id, { selected: !entry.selected })
                        }
                        className={`w-5 h-5 rounded-md border flex items-center justify-center transition ${
                          entry.selected
                            ? 'bg-crimson-600 border-crimson-600 text-white'
                            : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600'
                        }`}
                        aria-label="Toggle entry"
                      >
                        {entry.selected && <Check className="w-3.5 h-3.5" />}
                      </button>

                      <select
                        value={mode}
                        onChange={(e) =>
                          handleModeChange(
                            entry,
                            e.target.value as EntryModeOption
                          )
                        }
                        className="px-2 py-1 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                      >
                        <option value="expense">Expense</option>
                        <option value="income">Income</option>
                        <option value="credit-payable">Udharo: To Pay (Borrowed)</option>
                        <option value="credit-receivable">Udharo: To Receive (Gave/Lent)</option>
                        {openCredits.length > 0 && (
                          <option value="credit-settlement">Repay Open Debt</option>
                        )}
                      </select>

                      {entry.type === 'credit' &&
                        entry.action === 'transaction' && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextTerm: CreditTerm =
                                entry.creditTerm === 'long-term'
                                  ? 'short-term'
                                  : 'long-term';
                              updateEntry(entry.id, {
                                creditTerm: nextTerm,
                                dueDate: toISODate(
                                  addDaysMidnight(
                                    entry.date,
                                    nextTerm === 'long-term' ? 180 : 14
                                  )
                                ),
                              });
                            }}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                              entry.creditTerm === 'long-term'
                                ? 'bg-violet-500/15 border-violet-500/35 text-violet-700 dark:text-violet-300'
                                : 'bg-sky-500/15 border-sky-500/35 text-sky-700 dark:text-sky-300'
                            }`}
                            title="Toggle Short-Term vs Long-Term Loan"
                          >
                            {entry.creditTerm === 'long-term'
                              ? '🏛️ Long-Term'
                              : '⚡ Short-Term'}
                          </button>
                        )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-400">
                        {currencyMeta.symbol}
                      </span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        value={entry.convertedAmount || ''}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          updateEntry(entry.id, {
                            convertedAmount:
                              Number.isFinite(v) && v >= 0
                                ? roundForCurrency(v, currency)
                                : 0,
                          });
                        }}
                        className="w-24 px-2 py-1 rounded-lg text-xs font-extrabold text-right bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEntries((prev) =>
                            prev.filter((item) => item.id !== entry.id)
                          )
                        }
                        className="p-1 rounded-lg text-slate-400 hover:text-rose-500 transition"
                        aria-label="Remove parsed item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Card Row 2: Description + Category + Wallet / Party */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={entry.description}
                      onChange={(e) =>
                        updateEntry(entry.id, { description: e.target.value })
                      }
                      placeholder="Description"
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />

                    {entry.action === 'transaction' ? (
                      <select
                        value={entry.category}
                        onChange={(e) =>
                          updateEntry(entry.id, { category: e.target.value })
                        }
                        className="px-2 py-1.5 rounded-lg text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      >
                        {allCategoryNames.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        value={entry.matchedCreditId || ''}
                        onChange={(e) => {
                          const matched = openCredits.find(
                            (c) => c.id === e.target.value
                          );
                          updateEntry(entry.id, {
                            matchedCreditId: e.target.value,
                            partyName: matched?.partyName || entry.partyName,
                            creditDirection:
                              matched?.direction || entry.creditDirection,
                          });
                        }}
                        className="px-2 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200"
                      >
                        {openCredits.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.partyName} ({c.direction === 'payable' ? 'To Pay' : 'To Receive'}:{' '}
                            {formatCurrency(c.remaining, currency, { privacyMode })})
                          </option>
                        ))}
                      </select>
                    )}

                    {entry.type === 'credit' && entry.action === 'transaction' ? (
                      <input
                        type="text"
                        value={entry.partyName || ''}
                        onChange={(e) =>
                          updateEntry(entry.id, { partyName: e.target.value })
                        }
                        placeholder="Person / Shop name"
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/10 border border-amber-500/30 text-slate-900 dark:text-white"
                      />
                    ) : savingsAccounts.length > 0 ? (
                      <select
                        value={entry.accountId || ''}
                        onChange={(e) =>
                          updateEntry(entry.id, {
                            accountId: e.target.value || undefined,
                          })
                        }
                        className="px-2 py-1.5 rounded-lg text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      >
                        <option value="">No Wallet Linked</option>
                        {savingsAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="px-2.5 py-1.5 rounded-lg text-[11px] text-slate-400 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 flex items-center">
                        {formatCalendarDate(entry.date, calendar)}
                      </span>
                    )}
                  </div>

                  {/* Metadata line */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span>
                      Date: {formatCalendarDate(entry.date, calendar)}
                      {entry.dueDate && entry.type === 'credit' && entry.action === 'transaction'
                        ? ` • Due: ${formatCalendarDate(entry.dueDate, calendar)}`
                        : ''}
                    </span>
                    {entry.wasConverted && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 font-semibold">
                        Converted from{' '}
                        {formatCurrency(entry.rawAmount, entry.detectedCurrency)}{' '}
                        (1x)
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Save All Action Bar */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {selectedEntries.length} selected •{' '}
              {formatCurrency(
                selectedEntries.reduce((s, e) => s + e.convertedAmount, 0),
                currency,
                { privacyMode }
              )}{' '}
              total
            </span>
            <button
              type="button"
              onClick={handleCommitAll}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white shadow-sm shadow-emerald-600/25 transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Save All ({selectedEntries.length})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
