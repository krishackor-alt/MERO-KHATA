import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  HandCoins,
  LayoutDashboard,
  NotebookPen,
  PiggyBank,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  AccentColor,
  ActiveView,
  AppSettings,
  CreditItem,
  CreditTerm,
  CurrencyCode,
  DailyCheckIn,
  FutureCost,
  MeroKhataBackup,
  PersonalNote,
  QuickShortcut,
  RecurringBill,
  SavingsAccount,
  SavingsGoal,
  SmartBatchEntry,
  ThemeMode,
  Transaction,
  WishlistItem,
} from './types';
import {
  addDaysMidnight,
  getSalaryCycleWindow,
  isDateInCycle,
  toISODate,
} from './utils/calendar';
import {
  ACCENT_THEMES,
  convertCurrency,
  getDefaultShortcutsForCurrency,
  isBuiltinDefaultShortcutId,
  roundForCurrency,
} from './utils/currency';
import {
  convertSeedDataCurrency,
  createCleanEmptyData,
  createInitialSeedData,
} from './utils/seedData';
import {
  AutoSnapshot,
  buildBackupPayload,
  clearQuarantinedRaw,
  CURRENT_SCHEMA_VERSION,
  deleteAutoSnapshot,
  getQuarantinedRaw,
  InitialLoadResult,
  listAutoSnapshots,
  loadInitialStateSafe,
  mergeSettingsWithDefaults,
  migrateRawState,
  persistPrimaryToLocalStorage,
  readSnapshotsFromIdbVault,
  readStateFromIdbVault,
  requestPersistentStorage,
  saveAutoSnapshot,
  StorageHealth,
  StoredAppState,
  writeStateToIdbVault,
} from './utils/storage';
import { Header } from './components/Header';
import { DashboardView } from './components/DashboardView';
import {
  AddEntryModal,
  NewTransactionPayload,
} from './components/AddEntryModal';
import { KharchaPlannerView } from './components/KharchaPlannerView';
import {
  CreditLedgerView,
  NewCreditLedgerPayload,
} from './components/CreditLedgerView';
import { MonthlyTrackerView } from './components/MonthlyTrackerView';
import { SavingsFutureView } from './components/SavingsFutureView';
import { NotesJournalView } from './components/NotesJournalView';
import { SettingsView } from './components/SettingsView';
import {
  OnboardingResult,
  OnboardingSetup,
} from './components/OnboardingSetup';
import { PinLockScreen } from './components/PinLockScreen';

function applyAccountDelta(
  accounts: SavingsAccount[],
  accountId: string | undefined,
  delta: number,
  todayISO: string,
  currency: CurrencyCode
): SavingsAccount[] {
  if (!accountId || delta === 0) return accounts;
  return accounts.map((acc) =>
    acc.id === accountId
      ? {
          ...acc,
          balance: roundForCurrency(acc.balance + delta, currency),
          updatedAt: todayISO,
        }
      : acc
  );
}

export const App: React.FC = () => {
  const initialLoadRef = useRef<InitialLoadResult | null>(null);
  if (!initialLoadRef.current) {
    initialLoadRef.current = loadInitialStateSafe();
  }
  const initialLoad = initialLoadRef.current;

  const [appState, setAppStateRaw] = useState<StoredAppState>(
    () => initialLoad.state
  );
  const userMutatedRef = useRef(false);
  const setAppState: React.Dispatch<React.SetStateAction<StoredAppState>> =
    useCallback((updater) => {
      userMutatedRef.current = true;
      setAppStateRaw(updater);
    }, []);

  const [storageReady, setStorageReady] = useState<boolean>(
    () => initialLoad.source === 'localStorage'
  );
  const [autoSnapshots, setAutoSnapshots] = useState<AutoSnapshot[]>(() =>
    listAutoSnapshots()
  );
  const [storageHealth, setStorageHealth] = useState<StorageHealth | null>(
    null
  );
  const [recoveryBanner, setRecoveryBanner] = useState<{
    type: 'info' | 'success' | 'warning';
    title: string;
    message: string;
  } | null>(() => {
    if (initialLoad.didMigrate) {
      return {
        type: 'info',
        title: `Updated safely to Schema v${CURRENT_SCHEMA_VERSION}`,
        message: `All existing data was preserved from v${initialLoad.fromVersion ?? 1} and an automatic pre-update snapshot was saved.`,
      };
    }
    if (initialLoad.hadCorruptPrimary) {
      return {
        type: 'warning',
        title: 'Checking local safety vault...',
        message:
          'Primary browser storage looked damaged, so your raw data was quarantined safely instead of overwritten.',
      };
    }
    return null;
  });

  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [previousView, setPreviousView] =
    useState<Exclude<ActiveView, 'settings'>>('dashboard');
  const [insightsTab, setInsightsTab] = useState<'planner' | 'tracker'>(
    'planner'
  );
  const [cycleOffset, setCycleOffset] = useState<number>(0);

  // PIN Lock state
  const [isUnlocked, setIsUnlocked] = useState<boolean>(
    () => !initialLoad.state.settings.pinHash
  );

  // Add / Edit Entry Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addModalMode, setAddModalMode] = useState<'manual' | 'smart'>('manual');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const lastBatchUndoRef = useRef<{
    transactions: Transaction[];
    creditLedger: CreditItem[];
    savingsAccounts: SavingsAccount[];
  } | null>(null);
  const [hasBatchUndo, setHasBatchUndo] = useState(false);

  const {
    settings,
    transactions,
    creditLedger,
    kharchaPlan,
    savingsAccounts,
    savingsGoals,
    futureCosts,
    recurringBills,
    wishlist,
    notes,
    dailyCheckIns,
    impulseSavedTotal,
  } = appState;

  // Startup Persistent Storage request + IndexedDB vault recovery / hydration
  useEffect(() => {
    let active = true;

    const runStartupVaultCheck = async () => {
      try {
        const health = await requestPersistentStorage();
        if (active) setStorageHealth(health);

        if (initialLoad.source !== 'localStorage') {
          const idbState = await readStateFromIdbVault();
          const hasMeaningfulIdbData =
            idbState &&
            (initialLoad.hadCorruptPrimary ||
              idbState.settings.onboardingComplete ||
              idbState.transactions.length > 0 ||
              idbState.notes.length > 0 ||
              idbState.savingsAccounts.length > 0);

          if (active && idbState && hasMeaningfulIdbData && !userMutatedRef.current) {
            const restoredSettings = mergeSettingsWithDefaults(
              idbState.settings,
              true
            );
            if (restoredSettings.autoPrivacyOnLaunch) {
              restoredSettings.privacyMode = true;
            }
            const restored: StoredAppState = {
              ...idbState,
              schemaVersion: CURRENT_SCHEMA_VERSION,
              settings: restoredSettings,
            };
            setAppStateRaw(restored);
            if (restoredSettings.pinHash) {
              setIsUnlocked(false);
            }
            persistPrimaryToLocalStorage(restored);
            setRecoveryBanner({
              type: 'success',
              title: 'Recovered from Local Safety Vault',
              message: initialLoad.hadCorruptPrimary
                ? 'Primary storage was damaged, so your data was automatically restored from the IndexedDB vault.'
                : 'Your saved Mero Khata data was automatically restored from the IndexedDB safety vault.',
            });
          } else if (active && initialLoad.hadCorruptPrimary) {
            const idbSnaps = await readSnapshotsFromIdbVault();
            if (idbSnaps.length > 0) {
              setAutoSnapshots(idbSnaps);
            }
            setRecoveryBanner({
              type: 'warning',
              title: 'Stored data quarantined for safety',
              message:
                'Open Settings -> Categories & Data to restore an auto-snapshot or download the quarantined raw data.',
            });
          }
        } else {
          const currentSnaps = listAutoSnapshots();
          if (currentSnaps.length === 0) {
            const idbSnaps = await readSnapshotsFromIdbVault();
            if (active && idbSnaps.length > 0) {
              setAutoSnapshots(idbSnaps);
            }
          }
        }
      } finally {
        if (active) setStorageReady(true);
      }
    };

    void runStartupVaultCheck();
    return () => {
      active = false;
    };
  }, [initialLoad]);

  // Persist state to localStorage + IndexedDB mirror + daily rolling snapshot
  useEffect(() => {
    if (!storageReady) return;
    persistPrimaryToLocalStorage(appState);

    const idbTimer = setTimeout(() => {
      void writeStateToIdbVault(appState);
    }, 250);

    if (appState.settings.onboardingComplete) {
      const today = toISODate();
      setAutoSnapshots((prev) => {
        const alreadyToday = prev.some(
          (s) => s.reason === 'daily-auto' && s.createdAt.slice(0, 10) === today
        );
        if (alreadyToday) return prev;
        return saveAutoSnapshot(
          appState,
          'daily-auto',
          `Daily auto-save (${today})`
        );
      });
    }

    return () => clearTimeout(idbTimer);
  }, [appState, storageReady]);

  // Apply Dark/Light theme class + Accent Color attribute + Theme meta color
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-accent', settings.accentColor || 'crimson');

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        ACCENT_THEMES[settings.accentColor]?.hex || '#dc143c'
      );
    }
  }, [settings.theme, settings.accentColor]);

  const cycleWindow = useMemo(() => {
    return getSalaryCycleWindow(
      settings.salaryCycleDay,
      cycleOffset,
      undefined,
      settings.calendar
    );
  }, [settings.salaryCycleDay, cycleOffset, settings.calendar]);

  const cycleTransactions = useMemo(() => {
    return transactions.filter((tx) => isDateInCycle(tx.date, cycleWindow));
  }, [transactions, cycleWindow]);

  // Navigation helpers (preserving previous non-settings view)
  const navigateTo = (view: ActiveView) => {
    if (view === 'settings') {
      if (activeView !== 'settings') {
        setPreviousView(activeView);
      }
      setActiveView('settings');
    } else {
      setPreviousView(view);
      setActiveView(view);
    }
  };

  const toggleSettingsView = () => {
    if (activeView === 'settings') {
      setActiveView(previousView);
    } else {
      setPreviousView(activeView);
      setActiveView('settings');
    }
  };

  // Global Currency Switcher: converts ALL monetary values atomically
  const handleCurrencyChange = (newCurrency: CurrencyCode) => {
    if (newCurrency === settings.currency) return;

    setAppState((prev) => {
      const fromCurrency = prev.settings.currency;
      const rates = prev.settings.exchangeRatesToNPR;
      const conv = (val: number) =>
        convertCurrency(val, fromCurrency, newCurrency, rates);

      const customUserShortcuts = prev.settings.quickShortcuts
        .filter((qs) => !isBuiltinDefaultShortcutId(qs.id))
        .map((qs) => ({ ...qs, amount: conv(qs.amount) }));
      const hasBuiltins = prev.settings.quickShortcuts.some((qs) =>
        isBuiltinDefaultShortcutId(qs.id)
      );
      const nextQuickShortcuts = hasBuiltins
        ? [
            ...getDefaultShortcutsForCurrency(newCurrency),
            ...customUserShortcuts,
          ]
        : customUserShortcuts;

      return {
        ...prev,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        settings: {
          ...prev.settings,
          currency: newCurrency,
          monthlyBudgetLimit: conv(prev.settings.monthlyBudgetLimit),
          quickShortcuts: nextQuickShortcuts,
        },
        transactions: prev.transactions.map((tx) => ({
          ...tx,
          amount: conv(tx.amount),
        })),
        creditLedger: prev.creditLedger.map((cr) => ({
          ...cr,
          totalAmount: conv(cr.totalAmount),
          paidAmount: conv(cr.paidAmount),
          payments: cr.payments.map((p) => ({
            ...p,
            amount: conv(p.amount),
          })),
        })),
        kharchaPlan: {
          expectedMonthlyIncome: conv(prev.kharchaPlan.expectedMonthlyIncome),
          categoryEstimates: prev.kharchaPlan.categoryEstimates.map((est) => ({
            ...est,
            estimatedAmount: conv(est.estimatedAmount),
          })),
        },
        savingsAccounts: prev.savingsAccounts.map((acc) => ({
          ...acc,
          balance: conv(acc.balance),
        })),
        savingsGoals: prev.savingsGoals.map((goal) => ({
          ...goal,
          targetAmount: conv(goal.targetAmount),
          currentAmount: conv(goal.currentAmount),
        })),
        futureCosts: prev.futureCosts.map((fc) => ({
          ...fc,
          estimatedAmount: conv(fc.estimatedAmount),
        })),
        recurringBills: prev.recurringBills.map((bill) => ({
          ...bill,
          amount: conv(bill.amount),
        })),
        wishlist: prev.wishlist.map((w) => ({
          ...w,
          estimatedPrice: conv(w.estimatedPrice),
        })),
        notes: prev.notes,
        dailyCheckIns: prev.dailyCheckIns,
        impulseSavedTotal: conv(prev.impulseSavedTotal),
      };
    });
  };

  const handleUpdateSettings = (partial: Partial<AppSettings>) => {
    setAppState((prev) => ({
      ...prev,
      settings: mergeSettingsWithDefaults({ ...prev.settings, ...partial }, true),
    }));
  };

  const handleUpdateExchangeRates = (rates: Record<CurrencyCode, number>) => {
    handleUpdateSettings({ exchangeRatesToNPR: rates });
  };

  const handlePreviewThemeAccent = (
    theme: ThemeMode,
    accentColor: AccentColor
  ) => {
    handleUpdateSettings({ theme, accentColor });
  };

  const handleCompleteOnboarding = (result: OnboardingResult) => {
    setAppState((prev) => {
      const rates = prev.settings.exchangeRatesToNPR;
      const baseShortcuts = getDefaultShortcutsForCurrency(
        result.currency,
        result.startWithDemo
      );

      const nextData = result.startWithDemo
        ? convertSeedDataCurrency(
            createInitialSeedData(),
            result.currency,
            rates
          )
        : createCleanEmptyData();

      return {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        settings: {
          ...prev.settings,
          onboardingComplete: true,
          profileName: result.profileName,
          personalMotto: result.personalMotto,
          theme: result.theme,
          accentColor: result.accentColor,
          currency: result.currency,
          calendar: result.calendar,
          salaryCycleDay: result.salaryCycleDay,
          monthlyBudgetLimit: roundForCurrency(
            result.monthlyBudgetLimit,
            result.currency
          ),
          quickShortcuts: baseShortcuts,
          quickScratchpad: '',
        },
        ...nextData,
      };
    });
    setCycleOffset(0);
    setActiveView('dashboard');
  };

  const handleSkipOnboarding = () => {
    handleUpdateSettings({ onboardingComplete: true });
    setActiveView('dashboard');
  };

  const handleRerunOnboarding = () => {
    handleUpdateSettings({ onboardingComplete: false });
  };

  const handleCalendarToggle = () => {
    handleUpdateSettings({
      calendar: settings.calendar === 'BS' ? 'AD' : 'BS',
    });
  };

  const handleBudgetLimitChange = (limit: number) => {
    handleUpdateSettings({
      monthlyBudgetLimit: roundForCurrency(limit, settings.currency),
    });
  };

  // Add or Edit Transaction (with Two-Way Credit Ledger Sync + Optional Account Sync)
  const handleSaveTransaction = (
    payload: NewTransactionPayload,
    existingId?: string
  ) => {
    setAppState((prev) => {
      const nowISO = toISODate();
      let nextAccounts = prev.savingsAccounts;

      if (existingId) {
        const existingTx = prev.transactions.find((t) => t.id === existingId);
        if (!existingTx) return prev;

        if (existingTx.accountId && existingTx.type !== 'credit') {
          const reverseDelta =
            existingTx.type === 'income'
              ? -existingTx.amount
              : existingTx.amount;
          nextAccounts = applyAccountDelta(
            nextAccounts,
            existingTx.accountId,
            reverseDelta,
            nowISO,
            prev.settings.currency
          );
        }

        if (payload.accountId && payload.type !== 'credit') {
          const applyDelta =
            payload.type === 'income' ? payload.amount : -payload.amount;
          nextAccounts = applyAccountDelta(
            nextAccounts,
            payload.accountId,
            applyDelta,
            nowISO,
            prev.settings.currency
          );
        }

        let updatedCreditLedger = [...prev.creditLedger];
        let linkedCreditId = existingTx.linkedCreditId;

        if (payload.type === 'credit') {
          if (linkedCreditId) {
            updatedCreditLedger = updatedCreditLedger.map((cr) => {
              if (cr.id !== linkedCreditId) return cr;
              const newTotal = payload.amount;
              const newStatus: CreditItem['status'] =
                cr.paidAmount >= newTotal
                  ? 'settled'
                  : cr.paidAmount > 0
                  ? 'partial'
                  : 'pending';
              return {
                ...cr,
                direction: payload.creditDirection || 'payable',
                creditTerm:
                  payload.creditTerm || cr.creditTerm || 'short-term',
                partyName: payload.partyName || cr.partyName,
                description: payload.description,
                totalAmount: newTotal,
                category: payload.category,
                createdAt: payload.date,
                dueDate: payload.dueDate || cr.dueDate,
                status: newStatus,
              };
            });
          } else {
            linkedCreditId = `cr-${Date.now()}`;
            const term = payload.creditTerm || 'short-term';
            const newCreditItem: CreditItem = {
              id: linkedCreditId,
              direction: payload.creditDirection || 'payable',
              creditTerm: term,
              partyName: payload.partyName || 'Contact',
              description: payload.description,
              totalAmount: payload.amount,
              paidAmount: 0,
              category: payload.category,
              createdAt: payload.date,
              dueDate:
                payload.dueDate ||
                toISODate(
                  addDaysMidnight(payload.date, term === 'long-term' ? 180 : 14)
                ),
              status: 'pending',
              payments: [],
              linkedTransactionId: existingId,
            };
            updatedCreditLedger = [newCreditItem, ...updatedCreditLedger];
          }
        } else if (linkedCreditId) {
          updatedCreditLedger = updatedCreditLedger.filter(
            (cr) => cr.id !== linkedCreditId
          );
          linkedCreditId = undefined;
        }

        const updatedTransactions = prev.transactions.map((tx) =>
          tx.id === existingId
            ? {
                ...tx,
                type: payload.type,
                amount: payload.amount,
                category: payload.category,
                description: payload.description,
                date: payload.date,
                accountId:
                  payload.type !== 'credit' ? payload.accountId : undefined,
                creditDirection:
                  payload.type === 'credit'
                    ? payload.creditDirection
                    : undefined,
                creditTerm:
                  payload.type === 'credit'
                    ? payload.creditTerm || 'short-term'
                    : undefined,
                partyName:
                  payload.type === 'credit' ? payload.partyName : undefined,
                dueDate: payload.type === 'credit' ? payload.dueDate : undefined,
                linkedCreditId,
              }
            : tx
        );

        return {
          ...prev,
          transactions: updatedTransactions,
          creditLedger: updatedCreditLedger,
          savingsAccounts: nextAccounts,
        };
      }

      const newTxId = `tx-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      let linkedCreditId: string | undefined;
      let updatedCreditLedger = prev.creditLedger;

      if (payload.type === 'credit') {
        linkedCreditId = `cr-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 6)}`;
        const term = payload.creditTerm || 'short-term';
        const newCreditItem: CreditItem = {
          id: linkedCreditId,
          direction: payload.creditDirection || 'payable',
          creditTerm: term,
          partyName: payload.partyName || 'Contact',
          description: payload.description,
          totalAmount: payload.amount,
          paidAmount: 0,
          category: payload.category,
          createdAt: payload.date,
          dueDate:
            payload.dueDate ||
            toISODate(
              addDaysMidnight(payload.date, term === 'long-term' ? 180 : 14)
            ),
          status: 'pending',
          payments: [],
          linkedTransactionId: newTxId,
        };
        updatedCreditLedger = [newCreditItem, ...prev.creditLedger];
      } else if (payload.accountId) {
        const delta =
          payload.type === 'income' ? payload.amount : -payload.amount;
        nextAccounts = applyAccountDelta(
          nextAccounts,
          payload.accountId,
          delta,
          nowISO,
          prev.settings.currency
        );
      }

      const newTx: Transaction = {
        id: newTxId,
        type: payload.type,
        amount: payload.amount,
        category: payload.category,
        description: payload.description,
        date: payload.date,
        accountId: payload.type !== 'credit' ? payload.accountId : undefined,
        creditDirection:
          payload.type === 'credit' ? payload.creditDirection : undefined,
        creditTerm:
          payload.type === 'credit'
            ? payload.creditTerm || 'short-term'
            : undefined,
        partyName: payload.type === 'credit' ? payload.partyName : undefined,
        dueDate: payload.type === 'credit' ? payload.dueDate : undefined,
        linkedCreditId,
        createdAt: nowISO,
      };

      return {
        ...prev,
        transactions: [newTx, ...prev.transactions],
        creditLedger: updatedCreditLedger,
        savingsAccounts: nextAccounts,
      };
    });
  };

  // Delete Transaction (with 2-way Credit sync & Account balance reversal)
  const handleDeleteTransaction = (txId: string) => {
    setAppState((prev) => {
      const target = prev.transactions.find((t) => t.id === txId);
      if (!target) return prev;

      const updatedTransactions = prev.transactions.filter(
        (t) => t.id !== txId
      );
      const updatedCreditLedger = target.linkedCreditId
        ? prev.creditLedger.filter(
            (cr) =>
              cr.id !== target.linkedCreditId &&
              cr.linkedTransactionId !== txId
          )
        : prev.creditLedger.filter((cr) => cr.linkedTransactionId !== txId);

      const reverseDelta =
        target.accountId && target.type !== 'credit'
          ? target.type === 'income'
            ? -target.amount
            : target.amount
          : 0;

      const nextAccounts = applyAccountDelta(
        prev.savingsAccounts,
        target.accountId,
        reverseDelta,
        toISODate(),
        prev.settings.currency
      );

      return {
        ...prev,
        transactions: updatedTransactions,
        creditLedger: updatedCreditLedger,
        savingsAccounts: nextAccounts,
      };
    });
  };

  // 1-Tap Quick-Spend Shortcut Handler (syncs wallet balance if accountId linked)
  const handleQuickShortcutTrigger = (shortcut: QuickShortcut): string => {
    const newTxId = `tx-qs-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 5)}`;
    const today = toISODate();
    const roundedAmt = roundForCurrency(shortcut.amount, settings.currency);

    setAppState((prev) => {
      const newTx: Transaction = {
        id: newTxId,
        type: shortcut.type,
        amount: roundedAmt,
        category: shortcut.category,
        description: `${shortcut.emoji} ${shortcut.label}`,
        date: today,
        accountId: shortcut.accountId,
        createdAt: today,
      };
      const delta = shortcut.type === 'income' ? roundedAmt : -roundedAmt;
      const nextAccounts = applyAccountDelta(
        prev.savingsAccounts,
        shortcut.accountId,
        delta,
        today,
        prev.settings.currency
      );
      return {
        ...prev,
        transactions: [newTx, ...prev.transactions],
        savingsAccounts: nextAccounts,
      };
    });

    return newTxId;
  };

  const handleUndoLastBatch = () => {
    const snap = lastBatchUndoRef.current;
    if (!snap) return;
    setAppState((prev) => ({
      ...prev,
      transactions: snap.transactions,
      creditLedger: snap.creditLedger,
      savingsAccounts: snap.savingsAccounts,
    }));
    lastBatchUndoRef.current = null;
    setHasBatchUndo(false);
  };

  const handleCommitSmartBatch = (entries: SmartBatchEntry[]): number => {
    const validEntries = entries.filter(
      (e) =>
        e.selected &&
        Number.isFinite(e.convertedAmount) &&
        e.convertedAmount > 0
    );
    if (validEntries.length === 0) return 0;

    setAppState((prev) => {
      lastBatchUndoRef.current = {
        transactions: prev.transactions,
        creditLedger: prev.creditLedger,
        savingsAccounts: prev.savingsAccounts,
      };

      const cur = prev.settings.currency;
      const todayISO = toISODate();
      let nextTransactions = [...prev.transactions];
      let nextCreditLedger = [...prev.creditLedger];
      let nextAccounts = [...prev.savingsAccounts];

      validEntries.forEach((entry, idx) => {
        const roundedAmount = roundForCurrency(entry.convertedAmount, cur);
        const suffix = `${Date.now()}-${idx}-${Math.random()
          .toString(36)
          .slice(2, 5)}`;

        if (entry.action === 'credit-settlement' && entry.matchedCreditId) {
          const target = nextCreditLedger.find(
            (cr) => cr.id === entry.matchedCreditId
          );
          if (target) {
            const newPaidAmount = roundForCurrency(
              Math.min(target.totalAmount, target.paidAmount + roundedAmount),
              cur
            );
            const newRemaining = roundForCurrency(
              Math.max(0, target.totalAmount - newPaidAmount),
              cur
            );
            const isSettled = newRemaining <= 0;
            const settlementTxId = `tx-settle-${suffix}`;

            nextCreditLedger = nextCreditLedger.map((cr) => {
              if (cr.id !== target.id) return cr;
              return {
                ...cr,
                paidAmount: newPaidAmount,
                status: (isSettled
                  ? 'settled'
                  : 'partial') as CreditItem['status'],
                payments: [
                  ...cr.payments,
                  {
                    id: `pay-${suffix}`,
                    amount: roundedAmount,
                    date: entry.date || todayISO,
                    note: entry.description || 'Quick-Log repayment',
                    linkedSettlementTxId: settlementTxId,
                  },
                ],
              };
            });

            nextTransactions = nextTransactions.map((tx) => {
              if (
                tx.id === target.linkedTransactionId ||
                tx.linkedCreditId === target.id
              ) {
                return {
                  ...tx,
                  amount: newRemaining,
                  description: isSettled
                    ? `${target.description} (Settled)`
                    : `${target.description} (Paid ${newPaidAmount}/${target.totalAmount})`,
                };
              }
              return tx;
            });

            const txType =
              target.direction === 'payable' ? 'expense' : 'income';
            const cashSettlementTx: Transaction = {
              id: settlementTxId,
              type: txType,
              amount: roundedAmount,
              category: 'Udharo / Credit',
              description: `${
                target.direction === 'payable'
                  ? 'Paid Udharo to'
                  : 'Received Udharo from'
              } ${target.partyName}`,
              date: entry.date || todayISO,
              accountId: entry.accountId,
              partyName: target.partyName,
              isCreditSettlement: true,
              createdAt: todayISO,
            };
            nextTransactions = [cashSettlementTx, ...nextTransactions];

            if (entry.accountId) {
              const delta = txType === 'income' ? roundedAmount : -roundedAmount;
              nextAccounts = applyAccountDelta(
                nextAccounts,
                entry.accountId,
                delta,
                todayISO,
                cur
              );
            }
            return;
          }
        }

        // Standard transaction (expense, income, or new credit)
        const txId = `tx-${suffix}`;
        if (entry.type === 'credit') {
          const creditId = `cr-${suffix}`;
          const dir = entry.creditDirection || 'payable';
          const term = entry.creditTerm || 'short-term';
          const party = entry.partyName?.trim() || 'Contact';
          const due =
            entry.dueDate ||
            toISODate(
              addDaysMidnight(
                entry.date || todayISO,
                term === 'long-term' ? 180 : 14
              )
            );

          const newTx: Transaction = {
            id: txId,
            type: 'credit',
            amount: roundedAmount,
            category: entry.category || 'Udharo / Credit',
            description: entry.description.trim() || `${party} (${dir})`,
            date: entry.date || todayISO,
            creditDirection: dir,
            creditTerm: term,
            partyName: party,
            dueDate: due,
            linkedCreditId: creditId,
            createdAt: todayISO,
          };
          const newCredit: CreditItem = {
            id: creditId,
            direction: dir,
            creditTerm: term,
            partyName: party,
            description: entry.description.trim() || `${party} (${dir})`,
            totalAmount: roundedAmount,
            paidAmount: 0,
            category: entry.category || 'Udharo / Credit',
            createdAt: entry.date || todayISO,
            dueDate: due,
            status: 'pending',
            payments: [],
            linkedTransactionId: txId,
          };
          nextTransactions = [newTx, ...nextTransactions];
          nextCreditLedger = [newCredit, ...nextCreditLedger];
        } else {
          const newTx: Transaction = {
            id: txId,
            type: entry.type,
            amount: roundedAmount,
            category: entry.category || 'Others',
            description: entry.description.trim() || 'Quick-Log entry',
            date: entry.date || todayISO,
            accountId: entry.accountId,
            createdAt: todayISO,
          };
          nextTransactions = [newTx, ...nextTransactions];
          if (entry.accountId) {
            const delta =
              entry.type === 'income' ? roundedAmount : -roundedAmount;
            nextAccounts = applyAccountDelta(
              nextAccounts,
              entry.accountId,
              delta,
              todayISO,
              cur
            );
          }
        }
      });

      return {
        ...prev,
        transactions: nextTransactions,
        creditLedger: nextCreditLedger,
        savingsAccounts: nextAccounts,
      };
    });

    setHasBatchUndo(true);
    return validEntries.length;
  };

  // Credit Ledger Handlers (Two-way synced)
  const handleAddCreditItem = (payload: NewCreditLedgerPayload) => {
    setAppState((prev) => {
      const newCreditId = `cr-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const newTxId = `tx-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;

      const term = payload.creditTerm || 'short-term';

      const newCreditItem: CreditItem = {
        id: newCreditId,
        direction: payload.direction,
        creditTerm: term,
        partyName: payload.partyName,
        description: payload.description,
        totalAmount: payload.totalAmount,
        paidAmount: 0,
        category: payload.category,
        createdAt: payload.createdAt,
        dueDate: payload.dueDate,
        status: 'pending',
        payments: [],
        linkedTransactionId: newTxId,
      };

      const linkedDashboardTx: Transaction = {
        id: newTxId,
        type: 'credit',
        amount: payload.totalAmount,
        category: payload.category,
        description: payload.description,
        date: payload.createdAt,
        creditDirection: payload.direction,
        creditTerm: term,
        partyName: payload.partyName,
        dueDate: payload.dueDate,
        linkedCreditId: newCreditId,
        createdAt: toISODate(),
      };

      return {
        ...prev,
        transactions: [linkedDashboardTx, ...prev.transactions],
        creditLedger: [newCreditItem, ...prev.creditLedger],
      };
    });
  };

  const handleRecordCreditPayment = (
    creditId: string,
    paymentAmount: number,
    note: string,
    recordCashTx: boolean
  ) => {
    setAppState((prev) => {
      const target = prev.creditLedger.find((cr) => cr.id === creditId);
      if (!target) return prev;

      const today = toISODate();
      const newPaidAmount = roundForCurrency(
        Math.min(target.totalAmount, target.paidAmount + paymentAmount),
        prev.settings.currency
      );
      const newRemaining = roundForCurrency(
        Math.max(0, target.totalAmount - newPaidAmount),
        prev.settings.currency
      );
      const isSettled = newRemaining <= 0;
      const settlementTxId = recordCashTx
        ? `tx-settle-${Date.now()}`
        : undefined;

      const updatedCreditLedger = prev.creditLedger.map((cr) => {
        if (cr.id !== creditId) return cr;
        return {
          ...cr,
          paidAmount: newPaidAmount,
          status: (isSettled ? 'settled' : 'partial') as CreditItem['status'],
          payments: [
            ...cr.payments,
            {
              id: `pay-${Date.now()}`,
              amount: paymentAmount,
              date: today,
              note,
              linkedSettlementTxId: settlementTxId,
            },
          ],
        };
      });

      let updatedTransactions = prev.transactions.map((tx) => {
        if (
          tx.id === target.linkedTransactionId ||
          tx.linkedCreditId === creditId
        ) {
          return {
            ...tx,
            amount: newRemaining,
            description: isSettled
              ? `${target.description} (Settled)`
              : `${target.description} (Paid ${newPaidAmount}/${target.totalAmount})`,
          };
        }
        return tx;
      });

      if (recordCashTx && settlementTxId) {
        const cashSettlementTx: Transaction = {
          id: settlementTxId,
          type: target.direction === 'payable' ? 'expense' : 'income',
          amount: paymentAmount,
          category: 'Udharo / Credit',
          description: `${
            target.direction === 'payable'
              ? 'Paid Udharo to'
              : 'Received Udharo from'
          } ${target.partyName} (${note})`,
          date: today,
          partyName: target.partyName,
          isCreditSettlement: true,
          createdAt: today,
        };
        updatedTransactions = [cashSettlementTx, ...updatedTransactions];
      }

      return {
        ...prev,
        transactions: updatedTransactions,
        creditLedger: updatedCreditLedger,
      };
    });
  };

  const handleToggleCreditTerm = (creditId: string) => {
    setAppState((prev) => {
      const target = prev.creditLedger.find((cr) => cr.id === creditId);
      if (!target) return prev;
      const nextTerm: CreditTerm =
        target.creditTerm === 'long-term' ? 'short-term' : 'long-term';

      const updatedCreditLedger = prev.creditLedger.map((cr) =>
        cr.id === creditId ? { ...cr, creditTerm: nextTerm } : cr
      );
      const updatedTransactions = prev.transactions.map((tx) =>
        tx.linkedCreditId === creditId ||
        (target.linkedTransactionId && tx.id === target.linkedTransactionId)
          ? { ...tx, creditTerm: nextTerm }
          : tx
      );

      return {
        ...prev,
        creditLedger: updatedCreditLedger,
        transactions: updatedTransactions,
      };
    });
  };

  const handleDeleteCreditItem = (creditId: string) => {
    setAppState((prev) => {
      const target = prev.creditLedger.find((cr) => cr.id === creditId);
      const updatedCreditLedger = prev.creditLedger.filter(
        (cr) => cr.id !== creditId
      );
      const updatedTransactions = prev.transactions.filter(
        (tx) =>
          tx.linkedCreditId !== creditId &&
          (!target?.linkedTransactionId || tx.id !== target.linkedTransactionId)
      );
      return {
        ...prev,
        transactions: updatedTransactions,
        creditLedger: updatedCreditLedger,
      };
    });
  };

  // Savings Accounts & Goals Handlers
  const handleAddAccount = (
    payload: Omit<SavingsAccount, 'id' | 'updatedAt'>
  ) => {
    const newAcc: SavingsAccount = {
      ...payload,
      id: `acc-${Date.now()}`,
      updatedAt: toISODate(),
    };
    setAppState((prev) => ({
      ...prev,
      savingsAccounts: [newAcc, ...prev.savingsAccounts],
    }));
  };

  const handleAdjustAccountBalance = (accountId: string, delta: number) => {
    setAppState((prev) => ({
      ...prev,
      savingsAccounts: prev.savingsAccounts.map((acc) =>
        acc.id === accountId
          ? {
              ...acc,
              balance: roundForCurrency(
                Math.max(0, acc.balance + delta),
                prev.settings.currency
              ),
              updatedAt: toISODate(),
            }
          : acc
      ),
    }));
  };

  const handleDeleteAccount = (accountId: string) => {
    setAppState((prev) => ({
      ...prev,
      savingsAccounts: prev.savingsAccounts.filter((a) => a.id !== accountId),
    }));
  };

  const handleAddGoal = (payload: Omit<SavingsGoal, 'id' | 'createdAt'>) => {
    const newGoal: SavingsGoal = {
      ...payload,
      id: `goal-${Date.now()}`,
      createdAt: toISODate(),
    };
    setAppState((prev) => ({
      ...prev,
      savingsGoals: [newGoal, ...prev.savingsGoals],
    }));
  };

  const handleContributeGoal = (
    goalId: string,
    amount: number,
    deductFromAccountId?: string
  ) => {
    const today = toISODate();
    setAppState((prev) => {
      const updatedGoals = prev.savingsGoals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              currentAmount: roundForCurrency(
                g.currentAmount + amount,
                prev.settings.currency
              ),
            }
          : g
      );
      const updatedAccounts = deductFromAccountId
        ? applyAccountDelta(
            prev.savingsAccounts,
            deductFromAccountId,
            -amount,
            today,
            prev.settings.currency
          )
        : prev.savingsAccounts;

      return {
        ...prev,
        savingsGoals: updatedGoals,
        savingsAccounts: updatedAccounts,
      };
    });
  };

  const handleDeleteGoal = (goalId: string) => {
    setAppState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.filter((g) => g.id !== goalId),
    }));
  };

  // Future Costs & Recurring Bills Handlers
  const handleAddFutureCost = (
    payload: Omit<FutureCost, 'id' | 'status' | 'createdAt'>
  ) => {
    const newCost: FutureCost = {
      ...payload,
      id: `fc-${Date.now()}`,
      status: 'upcoming',
      createdAt: toISODate(),
    };
    setAppState((prev) => ({
      ...prev,
      futureCosts: [newCost, ...prev.futureCosts],
    }));
  };

  const handleConvertFutureCostToPaid = (costId: string) => {
    setAppState((prev) => {
      const target = prev.futureCosts.find((f) => f.id === costId);
      if (!target || target.status === 'paid') return prev;
      const today = toISODate();
      const txId = `tx-fc-${Date.now()}`;
      const newTx: Transaction = {
        id: txId,
        type: 'expense',
        amount: target.estimatedAmount,
        category: target.category,
        description: `${target.title} (Future Cost Paid)`,
        date: today,
        createdAt: today,
      };
      return {
        ...prev,
        transactions: [newTx, ...prev.transactions],
        futureCosts: prev.futureCosts.map((f) =>
          f.id === costId
            ? { ...f, status: 'paid', linkedTransactionId: txId }
            : f
        ),
      };
    });
  };

  const handleDeleteFutureCost = (costId: string) => {
    setAppState((prev) => ({
      ...prev,
      futureCosts: prev.futureCosts.filter((f) => f.id !== costId),
    }));
  };

  const handleAddRecurringBill = (payload: Omit<RecurringBill, 'id'>) => {
    const newBill: RecurringBill = {
      ...payload,
      id: `bill-${Date.now()}`,
    };
    setAppState((prev) => ({
      ...prev,
      recurringBills: [newBill, ...prev.recurringBills],
    }));
  };

  const handlePayRecurringBillThisCycle = (billId: string) => {
    setAppState((prev) => {
      const bill = prev.recurringBills.find((b) => b.id === billId);
      if (!bill) return prev;
      const today = toISODate();
      const newTx: Transaction = {
        id: `tx-bill-${Date.now()}`,
        type: 'expense',
        amount: bill.amount,
        category: bill.category,
        description: `${bill.title} (Recurring Bill)`,
        date: today,
        createdAt: today,
      };
      return {
        ...prev,
        transactions: [newTx, ...prev.transactions],
        recurringBills: prev.recurringBills.map((b) =>
          b.id === billId
            ? { ...b, lastPaidCycleStartISO: cycleWindow.startISO }
            : b
        ),
      };
    });
  };

  const handleDeleteRecurringBill = (billId: string) => {
    setAppState((prev) => ({
      ...prev,
      recurringBills: prev.recurringBills.filter((b) => b.id !== billId),
    }));
  };

  // Wishlist Handlers
  const handleAddWishlistItem = (
    payload: Omit<WishlistItem, 'id' | 'addedDate' | 'status'>
  ) => {
    const item: WishlistItem = {
      ...payload,
      id: `wish-${Date.now()}`,
      addedDate: toISODate(),
      status: 'cooling',
    };
    setAppState((prev) => ({
      ...prev,
      wishlist: [item, ...prev.wishlist],
    }));
  };

  const handlePromoteWishlistToFutureCost = (wishlistId: string) => {
    setAppState((prev) => {
      const target = prev.wishlist.find((w) => w.id === wishlistId);
      if (!target) return prev;
      const today = toISODate();
      const newCost: FutureCost = {
        id: `fc-wish-${Date.now()}`,
        title: target.title,
        estimatedAmount: target.estimatedPrice,
        targetDate: toISODate(addDaysMidnight(today, 30)),
        category: target.category,
        priority: 'optional',
        status: 'upcoming',
        notes: target.notes || 'Promoted from Wishlist',
        createdAt: today,
      };
      return {
        ...prev,
        futureCosts: [newCost, ...prev.futureCosts],
        wishlist: prev.wishlist.map((w) =>
          w.id === wishlistId ? { ...w, status: 'promoted' } : w
        ),
      };
    });
  };

  const handleBuyWishlistItem = (wishlistId: string) => {
    setAppState((prev) => {
      const target = prev.wishlist.find((w) => w.id === wishlistId);
      if (!target) return prev;
      const today = toISODate();
      const newTx: Transaction = {
        id: `tx-wish-${Date.now()}`,
        type: 'expense',
        amount: target.estimatedPrice,
        category: target.category,
        description: `${target.title} (Wishlist Purchase)`,
        date: today,
        createdAt: today,
      };
      return {
        ...prev,
        transactions: [newTx, ...prev.transactions],
        wishlist: prev.wishlist.map((w) =>
          w.id === wishlistId ? { ...w, status: 'bought' } : w
        ),
      };
    });
  };

  const handleResistWishlistItem = (wishlistId: string) => {
    setAppState((prev) => {
      const target = prev.wishlist.find((w) => w.id === wishlistId);
      if (!target) return prev;
      return {
        ...prev,
        impulseSavedTotal: roundForCurrency(
          prev.impulseSavedTotal + target.estimatedPrice,
          prev.settings.currency
        ),
        wishlist: prev.wishlist.map((w) =>
          w.id === wishlistId ? { ...w, status: 'resisted' } : w
        ),
      };
    });
  };

  const handleDeleteWishlistItem = (wishlistId: string) => {
    setAppState((prev) => ({
      ...prev,
      wishlist: prev.wishlist.filter((w) => w.id !== wishlistId),
    }));
  };

  // Notes & Daily Check-in Handlers
  const handleSaveNote = (
    payload: Omit<PersonalNote, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    const today = toISODate();
    setAppState((prev) => {
      if (existingId) {
        return {
          ...prev,
          notes: prev.notes.map((n) =>
            n.id === existingId ? { ...n, ...payload, updatedAt: today } : n
          ),
        };
      }
      const newNote: PersonalNote = {
        ...payload,
        id: `note-${Date.now()}`,
        createdAt: today,
        updatedAt: today,
      };
      return {
        ...prev,
        notes: [newNote, ...prev.notes],
      };
    });
  };

  const handleToggleChecklistItem = (noteId: string, itemId: string) => {
    const today = toISODate();
    setAppState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === noteId
          ? {
              ...n,
              updatedAt: today,
              checklist: n.checklist.map((c) =>
                c.id === itemId ? { ...c, done: !c.done } : c
              ),
            }
          : n
      ),
    }));
  };

  const handleTogglePinNote = (noteId: string) => {
    setAppState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === noteId ? { ...n, pinned: !n.pinned } : n
      ),
    }));
  };

  const handleDeleteNote = (noteId: string) => {
    setAppState((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== noteId),
    }));
  };

  const handlePromoteScratchpadToNote = () => {
    const text = settings.quickScratchpad.trim();
    if (!text) return;
    const today = toISODate();
    const firstLine = text.split('\n')[0].slice(0, 48) || 'Quick Scratchpad Note';
    const newNote: PersonalNote = {
      id: `note-scratch-${Date.now()}`,
      title: firstLine,
      kind: 'text',
      body: text,
      checklist: [],
      tag: 'Personal',
      color: 'amber',
      pinned: false,
      isSensitive: false,
      linkedDate: today,
      createdAt: today,
      updatedAt: today,
    };
    setAppState((prev) => ({
      ...prev,
      notes: [newNote, ...prev.notes],
      settings: {
        ...prev.settings,
        quickScratchpad: '',
      },
    }));
  };

  const handleSaveDailyCheckIn = (entry: Omit<DailyCheckIn, 'updatedAt'>) => {
    const today = toISODate();
    setAppState((prev) => {
      const exists = prev.dailyCheckIns.some((c) => c.date === entry.date);
      const nextList = exists
        ? prev.dailyCheckIns.map((c) =>
            c.date === entry.date ? { ...entry, updatedAt: today } : c
          )
        : [{ ...entry, updatedAt: today }, ...prev.dailyCheckIns];
      return {
        ...prev,
        dailyCheckIns: nextList,
      };
    });
  };

  // Backup, Restore, Snapshots, Quarantine, Start Fresh, & Reset Demo Data
  const handleExportBackup = () => {
    const today = toISODate();
    const backup = buildBackupPayload(appState, today);
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mero-khata-backup-${today}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    handleUpdateSettings({ lastBackupAt: today });
  };

  const handleCopyBackupJson = async (): Promise<boolean> => {
    const today = toISODate();
    const backup = buildBackupPayload(appState, today);
    const jsonText = JSON.stringify(backup, null, 2);

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(jsonText);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = jsonText;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        const copied = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (!copied) return false;
      }
      handleUpdateSettings({ lastBackupAt: today });
      return true;
    } catch {
      return false;
    }
  };

  const handleRestoreBackup = (backup: MeroKhataBackup) => {
    const snapsBeforeRestore = saveAutoSnapshot(
      appState,
      'pre-restore',
      'Before JSON restore'
    );
    setAutoSnapshots(snapsBeforeRestore);

    const migrated = migrateRawState(backup, false);
    if (migrated) {
      setAppState({
        ...migrated.state,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      });
    } else {
      const seed = createInitialSeedData();
      setAppState({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        settings: mergeSettingsWithDefaults(backup.settings, true),
        transactions: backup.transactions,
        creditLedger: backup.creditLedger,
        kharchaPlan: backup.kharchaPlan || seed.kharchaPlan,
        savingsAccounts: Array.isArray(backup.savingsAccounts)
          ? backup.savingsAccounts
          : [],
        savingsGoals: Array.isArray(backup.savingsGoals)
          ? backup.savingsGoals
          : [],
        futureCosts: Array.isArray(backup.futureCosts) ? backup.futureCosts : [],
        recurringBills: Array.isArray(backup.recurringBills)
          ? backup.recurringBills
          : [],
        wishlist: Array.isArray(backup.wishlist) ? backup.wishlist : [],
        notes: Array.isArray(backup.notes) ? backup.notes : [],
        dailyCheckIns: Array.isArray(backup.dailyCheckIns)
          ? backup.dailyCheckIns
          : [],
        impulseSavedTotal:
          typeof backup.impulseSavedTotal === 'number'
            ? backup.impulseSavedTotal
            : 0,
      });
    }
    setCycleOffset(0);
  };

  const handleCreateManualCheckpoint = () => {
    const label = `Manual checkpoint (${toISODate()})`;
    const next = saveAutoSnapshot(appState, 'manual-checkpoint', label);
    setAutoSnapshots(next);
  };

  const handleRestoreSnapshot = (snapshot: AutoSnapshot) => {
    const snapsBefore = saveAutoSnapshot(
      appState,
      'pre-restore',
      `Before restoring "${snapshot.label}"`
    );
    const migrated = migrateRawState(snapshot.state, false);
    if (migrated) {
      setAppState({
        ...migrated.state,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      });
    } else {
      setAppState({
        ...snapshot.state,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      });
    }
    setAutoSnapshots(snapsBefore);
    setCycleOffset(0);
    setRecoveryBanner({
      type: 'success',
      title: 'Snapshot restored',
      message: `Restored "${snapshot.label}" (${snapshot.txCount} transactions).`,
    });
  };

  const handleDeleteSnapshot = (snapshotId: string) => {
    setAutoSnapshots(deleteAutoSnapshot(snapshotId));
  };

  const handleDownloadQuarantinedRaw = () => {
    const quarantined = getQuarantinedRaw();
    if (!quarantined) return;
    const blob = new Blob([quarantined.raw], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mero-khata-quarantined-${toISODate()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleClearQuarantinedRaw = () => {
    clearQuarantinedRaw();
    setStorageHealth((prev) =>
      prev ? { ...prev, hasQuarantinedData: false } : prev
    );
  };

  const handleStartFresh = () => {
    const nextSnaps = saveAutoSnapshot(
      appState,
      'pre-reset',
      'Before Start Fresh reset'
    );
    setAutoSnapshots(nextSnaps);

    const empty = createCleanEmptyData();
    setAppState((prev) => ({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      settings: {
        ...prev.settings,
        quickScratchpad: '',
      },
      ...empty,
    }));
    setCycleOffset(0);
  };

  const handleResetDemoData = () => {
    const nextSnaps = saveAutoSnapshot(
      appState,
      'pre-reset',
      'Before loading demo data'
    );
    setAutoSnapshots(nextSnaps);

    setAppState((prev) => {
      const convertedSeed = convertSeedDataCurrency(
        createInitialSeedData(),
        prev.settings.currency,
        prev.settings.exchangeRatesToNPR
      );
      return {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        settings: mergeSettingsWithDefaults(
          {
            ...prev.settings,
            onboardingComplete: true,
          },
          true
        ),
        ...convertedSeed,
      };
    });
    setCycleOffset(0);
  };

  const activeCreditCount = useMemo(() => {
    return creditLedger.filter(
      (c) => c.status !== 'settled' && c.paidAmount < c.totalAmount
    ).length;
  }, [creditLedger]);

  // PIN Lock Gate
  if (!isUnlocked && settings.pinHash) {
    return (
      <PinLockScreen
        profileName={settings.profileName}
        pinHash={settings.pinHash}
        onUnlock={() => setIsUnlocked(true)}
      />
    );
  }

  // First-Time Personal Setup Gate
  if (!settings.onboardingComplete) {
    return (
      <OnboardingSetup
        initialSettings={settings}
        onPreviewThemeAccent={handlePreviewThemeAccent}
        onComplete={handleCompleteOnboarding}
        onSkip={handleSkipOnboarding}
      />
    );
  }

  const navItems: Array<{
    id: Exclude<ActiveView, 'settings'>;
    label: string;
    shortLabel: string;
    nepali: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      shortLabel: 'Home',
      nepali: 'ड्यासबोर्ड',
      icon: <LayoutDashboard className="w-4 h-4" />,
    },
    {
      id: 'savings',
      label: 'Savings & Future',
      shortLabel: 'Savings',
      nepali: 'बचत/भविष्य',
      icon: <PiggyBank className="w-4 h-4" />,
    },
    {
      id: 'notes',
      label: 'Notes & Journal',
      shortLabel: 'Notes',
      nepali: 'नोट्स',
      icon: <NotebookPen className="w-4 h-4" />,
    },
    {
      id: 'credit',
      label: 'Credit & Debt',
      shortLabel: 'Credit',
      nepali: 'उधारो',
      icon: <HandCoins className="w-4 h-4" />,
      badge: activeCreditCount,
    },
    {
      id: 'insights',
      label: 'Plan & Track',
      shortLabel: 'Plan',
      nepali: 'योजना/ट्र्याक',
      icon: <BarChart3 className="w-4 h-4" />,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 sm:pb-10">
      {/* Clean Minimal Top Header */}
      <Header
        settings={settings}
        isSettingsOpen={activeView === 'settings'}
        onCurrencyChange={handleCurrencyChange}
        onCalendarToggle={handleCalendarToggle}
        onTogglePrivacy={() =>
          handleUpdateSettings({ privacyMode: !settings.privacyMode })
        }
        onLockNow={() => setIsUnlocked(false)}
        onToggleSettings={toggleSettingsView}
        onOpenAddModal={(mode = 'manual') => {
          setEditingTx(null);
          setAddModalMode(mode);
          setIsAddModalOpen(true);
        }}
      />

      {/* Desktop / Tablet Navigation Bar */}
      <nav
        aria-label="Primary Navigation"
        className="hidden sm:block border-b border-slate-200/80 dark:border-slate-800/80 bg-white/60 dark:bg-slate-900/60 backdrop-blur-sm"
      >
        <div className="max-w-5xl mx-auto px-6 flex items-center gap-1.5 py-2 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 ${
                  active
                    ? 'bg-crimson-600 text-white shadow-sm shadow-crimson-600/20'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                <span
                  className={`text-[10px] font-normal hidden lg:inline ${
                    active ? 'text-white/80' : 'text-slate-400'
                  }`}
                >
                  ({item.nepali})
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                      active
                        ? 'bg-white text-crimson-600'
                        : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 py-5">
        {recoveryBanner && (
          <div
            className={`mb-4 rounded-2xl border px-4 py-3 flex items-start justify-between gap-3 shadow-sm ${
              recoveryBanner.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                : recoveryBanner.type === 'warning'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200'
                : 'bg-sky-500/10 border-sky-500/30 text-sky-800 dark:text-sky-200'
            }`}
          >
            <div className="flex items-start gap-2.5 text-xs">
              {recoveryBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
              ) : recoveryBanner.type === 'warning' ? (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
              ) : (
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-sky-500" />
              )}
              <div>
                <p className="font-bold">{recoveryBanner.title}</p>
                <p className="opacity-90 mt-0.5">{recoveryBanner.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRecoveryBanner(null)}
              className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition"
              aria-label="Dismiss notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div key={activeView} className="animate-viewEnter">
          {activeView === 'dashboard' && (
            <DashboardView
              settings={settings}
              cycleWindow={cycleWindow}
              cycleTransactions={cycleTransactions}
              allTransactions={transactions}
              savingsAccounts={savingsAccounts}
              futureCosts={futureCosts}
              creditLedger={creditLedger}
              dailyCheckIns={dailyCheckIns}
              onCycleOffsetChange={setCycleOffset}
              onBudgetLimitChange={handleBudgetLimitChange}
              onOpenAddModal={(mode = 'manual') => {
                setEditingTx(null);
                setAddModalMode(mode);
                setIsAddModalOpen(true);
              }}
              onEditTransaction={(tx) => {
                setEditingTx(tx);
                setAddModalMode('manual');
                setIsAddModalOpen(true);
              }}
              onDeleteTransaction={handleDeleteTransaction}
              onQuickShortcutTrigger={handleQuickShortcutTrigger}
              onUpdateScratchpad={(text) =>
                handleUpdateSettings({ quickScratchpad: text })
              }
              onPromoteScratchpadToNote={handlePromoteScratchpadToNote}
              onSaveDailyCheckIn={handleSaveDailyCheckIn}
              onCommitSmartBatch={handleCommitSmartBatch}
              onUndoLastBatch={handleUndoLastBatch}
              hasBatchUndo={hasBatchUndo}
              onExportBackup={handleExportBackup}
              onOpenSettings={() => navigateTo('settings')}
              onNavigateToView={navigateTo}
            />
          )}

          {activeView === 'savings' && (
            <SavingsFutureView
              settings={settings}
              cycleWindow={cycleWindow}
              creditLedger={creditLedger}
              savingsAccounts={savingsAccounts}
              savingsGoals={savingsGoals}
              futureCosts={futureCosts}
              recurringBills={recurringBills}
              wishlist={wishlist}
              impulseSavedTotal={impulseSavedTotal}
              onAddAccount={handleAddAccount}
              onAdjustAccountBalance={handleAdjustAccountBalance}
              onDeleteAccount={handleDeleteAccount}
              onAddGoal={handleAddGoal}
              onContributeGoal={handleContributeGoal}
              onDeleteGoal={handleDeleteGoal}
              onAddFutureCost={handleAddFutureCost}
              onConvertFutureCostToPaid={handleConvertFutureCostToPaid}
              onDeleteFutureCost={handleDeleteFutureCost}
              onAddRecurringBill={handleAddRecurringBill}
              onPayRecurringBillThisCycle={handlePayRecurringBillThisCycle}
              onDeleteRecurringBill={handleDeleteRecurringBill}
              onAddWishlistItem={handleAddWishlistItem}
              onPromoteWishlistToFutureCost={handlePromoteWishlistToFutureCost}
              onBuyWishlistItem={handleBuyWishlistItem}
              onResistWishlistItem={handleResistWishlistItem}
              onDeleteWishlistItem={handleDeleteWishlistItem}
            />
          )}

          {activeView === 'notes' && (
            <NotesJournalView
              settings={settings}
              cycleWindow={cycleWindow}
              allTransactions={transactions}
              notes={notes}
              dailyCheckIns={dailyCheckIns}
              onSaveNote={handleSaveNote}
              onToggleChecklistItem={handleToggleChecklistItem}
              onTogglePinNote={handleTogglePinNote}
              onDeleteNote={handleDeleteNote}
              onSaveDailyCheckIn={handleSaveDailyCheckIn}
            />
          )}

          {activeView === 'credit' && (
            <CreditLedgerView
              settings={settings}
              creditLedger={creditLedger}
              onAddCreditItem={handleAddCreditItem}
              onRecordPayment={handleRecordCreditPayment}
              onToggleCreditTerm={handleToggleCreditTerm}
              onDeleteCreditItem={handleDeleteCreditItem}
              onNavigateToDashboard={() => navigateTo('dashboard')}
            />
          )}

          {activeView === 'insights' && (
            <div className="space-y-5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInsightsTab('planner')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                    insightsTab === 'planner'
                      ? 'bg-crimson-600 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <ClipboardList className="w-4 h-4" />
                  <span>Kharcha Planner & Variance</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInsightsTab('tracker')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                    insightsTab === 'tracker'
                      ? 'bg-crimson-600 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>Monthly Tracker & CSV Export</span>
                </button>
              </div>

              {insightsTab === 'planner' ? (
                <KharchaPlannerView
                  settings={settings}
                  kharchaPlan={kharchaPlan}
                  cycleWindow={cycleWindow}
                  cycleTransactions={cycleTransactions}
                  onUpdatePlan={(updated) =>
                    setAppState((prev) => ({ ...prev, kharchaPlan: updated }))
                  }
                  onSyncBudgetFromPlan={(totalPlanned) =>
                    handleBudgetLimitChange(totalPlanned)
                  }
                />
              ) : (
                <MonthlyTrackerView
                  settings={settings}
                  cycleWindow={cycleWindow}
                  cycleTransactions={cycleTransactions}
                  allTransactions={transactions}
                  onCycleOffsetChange={setCycleOffset}
                />
              )}
            </div>
          )}

          {activeView === 'settings' && (
            <SettingsView
              settings={settings}
              savingsAccounts={savingsAccounts}
              allTransactions={transactions}
              autoSnapshots={autoSnapshots}
              storageHealth={storageHealth}
              onBack={() => setActiveView(previousView)}
              onUpdateSettings={handleUpdateSettings}
              onCurrencyChange={handleCurrencyChange}
              onUpdateExchangeRates={handleUpdateExchangeRates}
              onExportBackup={handleExportBackup}
              onCopyBackupJson={handleCopyBackupJson}
              onRestoreBackup={handleRestoreBackup}
              onCreateCheckpoint={handleCreateManualCheckpoint}
              onRestoreSnapshot={handleRestoreSnapshot}
              onDeleteSnapshot={handleDeleteSnapshot}
              onDownloadQuarantinedRaw={handleDownloadQuarantinedRaw}
              onClearQuarantinedRaw={handleClearQuarantinedRaw}
              onStartFresh={handleStartFresh}
              onResetDemoData={handleResetDemoData}
              onRerunOnboarding={handleRerunOnboarding}
            />
          )}
        </div>
      </main>

      {/* Single Clean Mobile + FAB (hidden in Settings) */}
      {activeView !== 'settings' && (
        <div className="sm:hidden fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30">
          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setAddModalMode('manual');
              setIsAddModalOpen(true);
            }}
            className="w-12 h-12 rounded-full bg-gradient-to-br from-crimson-500 to-crimson-700 hover:scale-105 active:scale-90 text-white shadow-lg shadow-crimson-600/40 flex items-center justify-center transition-all"
            aria-label="Add Entry"
            title="Add Entry (Manual or Smart Add)"
          >
            <Plus className="w-6 h-6" />
          </button>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar (5 Tabs) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 safe-bottom bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/90 dark:border-slate-800 px-1.5 py-1.5"
      >
        <div className="grid grid-cols-5 gap-1">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 relative transition-all active:scale-95 ${
                  active
                    ? 'bg-crimson-500/10 text-crimson-600 dark:text-crimson-400 font-bold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {item.icon}
                <span className="text-[10px] leading-tight truncate max-w-full">
                  {item.shortLabel}
                </span>
                {active && (
                  <span className="w-1 h-1 rounded-full bg-crimson-500 animate-popIn" />
                )}
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="absolute top-1 right-2.5 px-1.5 rounded-full text-[9px] font-bold bg-amber-500 text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Add Entry & Smart Add Modal */}
      <AddEntryModal
        isOpen={isAddModalOpen}
        initialMode={addModalMode}
        editingTransaction={editingTx}
        settings={settings}
        savingsAccounts={savingsAccounts}
        creditLedger={creditLedger}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingTx(null);
        }}
        onSave={handleSaveTransaction}
        onCommitSmartBatch={handleCommitSmartBatch}
      />
    </div>
  );
};

export default App;
