import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Banknote,
  Building2,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  Landmark,
  PiggyBank,
  Plus,
  Repeat,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  AppSettings,
  CreditItem,
  FutureCost,
  RecurringBill,
  SavingsAccount,
  SavingsAccountType,
  SavingsGoal,
  WishlistItem,
} from '../types';
import {
  addDaysMidnight,
  calculateSinkingFund,
  diffDaysMidnight,
  formatCalendarDate,
  SalaryCycleWindow,
  toISODate,
} from '../utils/calendar';
import {
  CURRENCIES,
  formatCurrency,
  getExpenseCategories,
  roundForCurrency,
} from '../utils/currency';
import { CalendarDateInput } from './CalendarDateInput';

interface SavingsFutureViewProps {
  settings: AppSettings;
  cycleWindow: SalaryCycleWindow;
  creditLedger: CreditItem[];
  savingsAccounts: SavingsAccount[];
  savingsGoals: SavingsGoal[];
  futureCosts: FutureCost[];
  recurringBills: RecurringBill[];
  wishlist: WishlistItem[];
  impulseSavedTotal: number;
  // Accounts
  onAddAccount: (payload: Omit<SavingsAccount, 'id' | 'updatedAt'>) => void;
  onAdjustAccountBalance: (accountId: string, delta: number) => void;
  onDeleteAccount: (accountId: string) => void;
  // Goals
  onAddGoal: (payload: Omit<SavingsGoal, 'id' | 'createdAt'>) => void;
  onContributeGoal: (goalId: string, amount: number, deductFromAccountId?: string) => void;
  onDeleteGoal: (goalId: string) => void;
  // Future Costs
  onAddFutureCost: (payload: Omit<FutureCost, 'id' | 'status' | 'createdAt'>) => void;
  onConvertFutureCostToPaid: (costId: string) => void;
  onDeleteFutureCost: (costId: string) => void;
  // Recurring Bills
  onAddRecurringBill: (payload: Omit<RecurringBill, 'id'>) => void;
  onPayRecurringBillThisCycle: (billId: string) => void;
  onDeleteRecurringBill: (billId: string) => void;
  // Wishlist
  onAddWishlistItem: (payload: Omit<WishlistItem, 'id' | 'addedDate' | 'status'>) => void;
  onPromoteWishlistToFutureCost: (wishlistId: string) => void;
  onBuyWishlistItem: (wishlistId: string) => void;
  onResistWishlistItem: (wishlistId: string) => void;
  onDeleteWishlistItem: (wishlistId: string) => void;
}

type SavingsTab = 'savings' | 'future' | 'wishlist';

const ACCOUNT_TYPE_LABELS: Record<
  SavingsAccountType,
  { label: string; icon: React.ReactNode; badgeClass: string }
> = {
  cash: {
    label: 'Cash',
    icon: <Banknote className="w-4 h-4" />,
    badgeClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  },
  bank: {
    label: 'Bank',
    icon: <Building2 className="w-4 h-4" />,
    badgeClass: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
  },
  wallet: {
    label: 'Digital Wallet',
    icon: <Smartphone className="w-4 h-4" />,
    badgeClass: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400',
  },
  emergency: {
    label: 'Emergency Fund',
    icon: <ShieldAlert className="w-4 h-4" />,
    badgeClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  },
  investment: {
    label: 'FD / Investment',
    icon: <TrendingUp className="w-4 h-4" />,
    badgeClass: 'bg-teal-500/10 text-teal-600 dark:text-teal-400',
  },
  other: {
    label: 'Other Bucket',
    icon: <Wallet className="w-4 h-4" />,
    badgeClass: 'bg-slate-500/10 text-slate-600 dark:text-slate-400',
  },
};

export const SavingsFutureView: React.FC<SavingsFutureViewProps> = ({
  settings,
  cycleWindow,
  creditLedger,
  savingsAccounts,
  savingsGoals,
  futureCosts,
  recurringBills,
  wishlist,
  impulseSavedTotal,
  onAddAccount,
  onAdjustAccountBalance,
  onDeleteAccount,
  onAddGoal,
  onContributeGoal,
  onDeleteGoal,
  onAddFutureCost,
  onConvertFutureCostToPaid,
  onDeleteFutureCost,
  onAddRecurringBill,
  onPayRecurringBillThisCycle,
  onDeleteRecurringBill,
  onAddWishlistItem,
  onPromoteWishlistToFutureCost,
  onBuyWishlistItem,
  onResistWishlistItem,
  onDeleteWishlistItem,
}) => {
  const { currency, calendar, privacyMode, customCategories } = settings;
  const currencyMeta = CURRENCIES[currency];
  const todayISO = toISODate();
  const expenseCategories = useMemo(
    () => getExpenseCategories(customCategories),
    [customCategories]
  );

  const [activeTab, setActiveTab] = useState<SavingsTab>('savings');

  // Account form & quick adjust state
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<SavingsAccountType>('bank');
  const [accBalance, setAccBalance] = useState('');
  const [accNote, setAccNote] = useState('');
  const [adjustingAccId, setAdjustingAccId] = useState<string | null>(null);
  const [adjustAmount, setAdjustAmount] = useState('');

  // Goal form & contribute state
  const [showAddGoal, setShowAddGoal] = useState(false);
  const [goalEmoji, setGoalEmoji] = useState('🎯');
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('0');
  const [goalDate, setGoalDate] = useState(
    toISODate(addDaysMidnight(todayISO, 90))
  );
  const [goalLinkedAcc, setGoalLinkedAcc] = useState('');
  const [contributingGoalId, setContributingGoalId] = useState<string | null>(null);
  const [contributeAmt, setContributeAmt] = useState('');
  const [contributeDeductAcc, setContributeDeductAcc] = useState('');

  // Future Cost form state
  const [showAddFuture, setShowAddFuture] = useState(false);
  const [fcTitle, setFcTitle] = useState('');
  const [fcAmount, setFcAmount] = useState('');
  const [fcCategory, setFcCategory] = useState(expenseCategories[0] || 'Others');
  const [fcDate, setFcDate] = useState(toISODate(addDaysMidnight(todayISO, 30)));
  const [fcPriority, setFcPriority] = useState<'must-have' | 'optional'>('must-have');
  const [fcNotes, setFcNotes] = useState('');

  // Recurring Bill form state
  const [showAddBill, setShowAddBill] = useState(false);
  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billCategory, setBillCategory] = useState('Rent & Utilities');
  const [billDueDay, setBillDueDay] = useState('1');
  const [billNotes, setBillNotes] = useState('');

  // Wishlist form state
  const [showAddWish, setShowAddWish] = useState(false);
  const [wishTitle, setWishTitle] = useState('');
  const [wishPrice, setWishPrice] = useState('');
  const [wishCategory, setWishCategory] = useState('Shopping');
  const [wishCooldown, setWishCooldown] = useState('7');
  const [wishUrl, setWishUrl] = useState('');
  const [wishNotes, setWishNotes] = useState('');
  const [showWishHistory, setShowWishHistory] = useState(false);

  // Summary metrics
  const netWorthStats = useMemo(() => {
    const totalSavingsBalance = savingsAccounts.reduce(
      (sum, acc) => sum + acc.balance,
      0
    );
    let receivables = 0;
    let payables = 0;
    for (const cr of creditLedger) {
      const remaining = Math.max(0, cr.totalAmount - cr.paidAmount);
      if (cr.status === 'settled' || remaining <= 0) continue;
      if (cr.direction === 'receivable') receivables += remaining;
      else payables += remaining;
    }
    const trueNetWorth = totalSavingsBalance + receivables - payables;

    const upcomingFutureTotal = futureCosts
      .filter((fc) => fc.status === 'upcoming')
      .reduce((sum, fc) => sum + fc.estimatedAmount, 0);

    const unpaidBillsThisCycle = recurringBills
      .filter((b) => b.lastPaidCycleStartISO !== cycleWindow.startISO)
      .reduce((sum, b) => sum + b.amount, 0);

    return {
      totalSavingsBalance,
      receivables,
      payables,
      trueNetWorth,
      upcomingFutureTotal,
      unpaidBillsThisCycle,
    };
  }, [savingsAccounts, creditLedger, futureCosts, recurringBills, cycleWindow.startISO]);

  const activeFutureCosts = useMemo(
    () =>
      futureCosts
        .filter((f) => f.status === 'upcoming')
        .sort((a, b) => (a.targetDate > b.targetDate ? 1 : -1)),
    [futureCosts]
  );

  const paidFutureCosts = useMemo(
    () => futureCosts.filter((f) => f.status === 'paid'),
    [futureCosts]
  );

  const activeWishlist = useMemo(
    () => wishlist.filter((w) => w.status === 'cooling'),
    [wishlist]
  );
  const archivedWishlist = useMemo(
    () => wishlist.filter((w) => w.status !== 'cooling'),
    [wishlist]
  );

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const bal = parseFloat(accBalance);
    if (!accName.trim() || !Number.isFinite(bal) || bal < 0) return;
    onAddAccount({
      name: accName.trim(),
      accountType: accType,
      balance: roundForCurrency(bal, currency),
      note: accNote.trim() || undefined,
    });
    setAccName('');
    setAccBalance('');
    setAccNote('');
    setShowAddAccount(false);
  };

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(goalTarget);
    const current = parseFloat(goalCurrent || '0');
    if (!goalTitle.trim() || !Number.isFinite(target) || target <= 0) return;
    onAddGoal({
      title: goalTitle.trim(),
      emoji: goalEmoji.trim() || '🎯',
      targetAmount: roundForCurrency(target, currency),
      currentAmount: roundForCurrency(Math.max(0, current || 0), currency),
      targetDate: goalDate || undefined,
      linkedAccountId: goalLinkedAcc || undefined,
    });
    setGoalTitle('');
    setGoalTarget('');
    setGoalCurrent('0');
    setShowAddGoal(false);
  };

  const handleCreateFutureCost = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(fcAmount);
    if (!fcTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
    onAddFutureCost({
      title: fcTitle.trim(),
      estimatedAmount: roundForCurrency(amt, currency),
      targetDate: fcDate,
      category: fcCategory,
      priority: fcPriority,
      notes: fcNotes.trim() || undefined,
    });
    setFcTitle('');
    setFcAmount('');
    setFcNotes('');
    setShowAddFuture(false);
  };

  const handleCreateBill = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(billAmount);
    const day = Math.max(1, Math.min(31, Math.round(Number(billDueDay) || 1)));
    if (!billTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
    onAddRecurringBill({
      title: billTitle.trim(),
      amount: roundForCurrency(amt, currency),
      category: billCategory,
      dueDay: day,
      notes: billNotes.trim() || undefined,
    });
    setBillTitle('');
    setBillAmount('');
    setBillNotes('');
    setShowAddBill(false);
  };

  const handleCreateWishlist = (e: React.FormEvent) => {
    e.preventDefault();
    const price = parseFloat(wishPrice);
    const days = Math.max(1, Math.round(Number(wishCooldown) || 7));
    if (!wishTitle.trim() || !Number.isFinite(price) || price <= 0) return;
    onAddWishlistItem({
      title: wishTitle.trim(),
      estimatedPrice: roundForCurrency(price, currency),
      category: wishCategory,
      cooldownDays: days,
      url: wishUrl.trim() || undefined,
      notes: wishNotes.trim() || undefined,
    });
    setWishTitle('');
    setWishPrice('');
    setWishUrl('');
    setWishNotes('');
    setShowAddWish(false);
  };

  return (
    <div className="space-y-5">
      {/* Top True Net Worth & Savings Overview Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-crimson-950 text-white p-5 sm:p-6 shadow-xl border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 uppercase tracking-wider">
              <Landmark className="w-4 h-4 text-emerald-400" />
              <span>True Net Worth (कुल सम्पत्ति)</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-1">
              {formatCurrency(netWorthStats.trueNetWorth, currency, {
                showSign: true,
                privacyMode,
              })}
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              Wallets & Savings ({formatCurrency(netWorthStats.totalSavingsBalance, currency, { privacyMode })}) +
              Receivable ({formatCurrency(netWorthStats.receivables, currency, { privacyMode })}) −
              Payable ({formatCurrency(netWorthStats.payables, currency, { privacyMode })})
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:min-w-[300px]">
            <div className="p-3 rounded-xl bg-white/10 border border-white/15">
              <span className="text-[11px] text-slate-300 block">
                Upcoming Future Costs
              </span>
              <span className="text-sm sm:text-base font-extrabold text-amber-300">
                {formatCurrency(netWorthStats.upcomingFutureTotal, currency, {
                  privacyMode,
                })}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-white/10 border border-white/15">
              <span className="text-[11px] text-slate-300 block">
                Unpaid Bills (Cycle)
              </span>
              <span className="text-sm sm:text-base font-extrabold text-rose-300">
                {formatCurrency(netWorthStats.unpaidBillsThisCycle, currency, {
                  privacyMode,
                })}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Internal Pill Switcher */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {(
          [
            {
              id: 'savings',
              label: `Current Savings & Wallets (${savingsAccounts.length})`,
              icon: <PiggyBank className="w-4 h-4" />,
            },
            {
              id: 'future',
              label: `Future Costs & Bills (${activeFutureCosts.length + recurringBills.length})`,
              icon: <CalendarClock className="w-4 h-4" />,
            },
            {
              id: 'wishlist',
              label: `Wishlist & Impulse Guard (${activeWishlist.length})`,
              icon: <Flame className="w-4 h-4" />,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition ${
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

      {/* TAB 1: Current Savings & Wallets + Savings Goals */}
      {activeTab === 'savings' && (
        <div className="space-y-6">
          {/* Accounts / Wallets */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Current Savings & Accounts (बचत र खाताहरू)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Track where your money sits across Cash, Bank, Digital Wallets, Emergency Fund, and Investments.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddAccount((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-crimson-600 hover:bg-crimson-700 text-white transition"
              >
                <Plus className="w-4 h-4" />
                <span>{showAddAccount ? 'Close' : 'Add Account / Bucket'}</span>
              </button>
            </div>

            {showAddAccount && (
              <form
                onSubmit={handleCreateAccount}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-4 gap-3"
              >
                <input
                  type="text"
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="Account name (e.g., Nabil Bank)"
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <select
                  value={accType}
                  onChange={(e) => setAccType(e.target.value as SavingsAccountType)}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                >
                  <option value="cash">Cash in Hand</option>
                  <option value="bank">Bank Account</option>
                  <option value="wallet">Digital Wallet (eSewa/Khalti)</option>
                  <option value="emergency">Emergency Reserve</option>
                  <option value="investment">FD / SIP / Investment</option>
                  <option value="other">Other Bucket</option>
                </select>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  required
                  value={accBalance}
                  onChange={(e) => setAccBalance(e.target.value)}
                  placeholder={`Balance (${currencyMeta.symbol})`}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={accNote}
                    onChange={(e) => setAccNote(e.target.value)}
                    placeholder="Note (optional)"
                    className="flex-1 px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {savingsAccounts.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">
                No savings accounts yet. Add your cash, bank, or digital wallet to track current savings.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {savingsAccounts.map((acc) => {
                  const meta = ACCOUNT_TYPE_LABELS[acc.accountType] || ACCOUNT_TYPE_LABELS.other;
                  const isAdjusting = adjustingAccId === acc.id;

                  return (
                    <div
                      key={acc.id}
                      className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${meta.badgeClass}`}
                          >
                            {meta.icon}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {acc.name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {meta.label}
                              {acc.note ? ` • ${acc.note}` : ''}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeleteAccount(acc.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                          title="Delete account"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-baseline justify-between">
                        <span className="text-xl font-extrabold text-slate-900 dark:text-white">
                          {formatCurrency(acc.balance, currency, { privacyMode })}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustingAccId(isAdjusting ? null : acc.id);
                            setAdjustAmount('');
                          }}
                          className="text-xs font-bold text-crimson-600 dark:text-crimson-400 hover:underline"
                        >
                          {isAdjusting ? 'Close' : '+ Deposit / − Withdraw'}
                        </button>
                      </div>

                      {isAdjusting && (
                        <div className="flex items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="any"
                            value={adjustAmount}
                            onChange={(e) => setAdjustAmount(e.target.value)}
                            placeholder={`Amount (${currencyMeta.symbol})`}
                            className="flex-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const num = parseFloat(adjustAmount);
                              if (Number.isFinite(num) && num > 0) {
                                onAdjustAccountBalance(acc.id, roundForCurrency(num, currency));
                                setAdjustingAccId(null);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white"
                          >
                            + Add
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const num = parseFloat(adjustAmount);
                              if (Number.isFinite(num) && num > 0) {
                                onAdjustAccountBalance(acc.id, -roundForCurrency(num, currency));
                                setAdjustingAccId(null);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 text-white"
                          >
                            − Take
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Savings Goals */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Target className="w-5 h-5 text-crimson-500" />
                  <span>Personal Savings Goals (बचत लक्ष्यहरू)</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Track dedicated savings targets with progress bars and 1-tap contributions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddGoal((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-800 text-white border border-slate-700 transition"
              >
                <Plus className="w-4 h-4" />
                <span>{showAddGoal ? 'Close' : 'New Goal'}</span>
              </button>
            </div>

            {showAddGoal && (
              <form
                onSubmit={handleCreateGoal}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-6 gap-2.5"
              >
                <input
                  type="text"
                  maxLength={4}
                  value={goalEmoji}
                  onChange={(e) => setGoalEmoji(e.target.value)}
                  className="px-2 py-2 rounded-xl text-xs text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <input
                  type="text"
                  required
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Goal title (e.g., New Bike)"
                  className="sm:col-span-2 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="any"
                  required
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  placeholder={`Target (${currencyMeta.symbol})`}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={goalCurrent}
                  onChange={(e) => setGoalCurrent(e.target.value)}
                  placeholder={`Saved so far`}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <CalendarDateInput
                  calendar={calendar}
                  allowClear
                  placeholder="Target date (Optional)"
                  value={goalDate}
                  onChange={setGoalDate}
                  className="px-2.5 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <select
                  value={goalLinkedAcc}
                  onChange={(e) => setGoalLinkedAcc(e.target.value)}
                  className="sm:col-span-4 px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                >
                  <option value="">Link to Savings Account (Optional)</option>
                  {savingsAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="sm:col-span-2 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  Create Goal
                </button>
              </form>
            )}

            {savingsGoals.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">
                No savings goals yet. Set a target to stay motivated!
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {savingsGoals.map((goal) => {
                  const pct =
                    goal.targetAmount > 0
                      ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100)
                      : 100;
                  const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
                  const isDone = remaining <= 0;
                  const isContributing = contributingGoalId === goal.id;

                  return (
                    <div
                      key={goal.id}
                      className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xl">{goal.emoji || '🎯'}</span>
                          <div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                              {goal.title}
                            </h4>
                            {goal.targetDate && (
                              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                Target: {formatCalendarDate(goal.targetDate, calendar)}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteGoal(goal.id)}
                          className="p-1 text-slate-400 hover:text-rose-500"
                          title="Delete goal"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {formatCurrency(goal.currentAmount, currency, { privacyMode })}
                          </span>
                          <span className="text-slate-500">
                            Goal: {formatCurrency(goal.targetAmount, currency, { privacyMode })} ({pct.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isDone ? 'bg-emerald-500' : 'bg-crimson-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      {isDone ? (
                        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Goal Reached!</span>
                        </div>
                      ) : isContributing ? (
                        <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                          <div className="flex gap-2">
                            <input
                              type="number"
                              inputMode="decimal"
                              min="1"
                              step="any"
                              value={contributeAmt}
                              onChange={(e) => setContributeAmt(e.target.value)}
                              placeholder={`Amount (${currencyMeta.symbol})`}
                              className="flex-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                            />
                            <select
                              value={contributeDeductAcc}
                              onChange={(e) => setContributeDeductAcc(e.target.value)}
                              className="px-2 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                            >
                              <option value="">Don&apos;t deduct account</option>
                              {savingsAccounts.map((acc) => (
                                <option key={acc.id} value={acc.id}>
                                  From: {acc.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setContributingGoalId(null)}
                              className="px-3 py-1 rounded-lg text-xs font-semibold text-slate-500"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const amt = parseFloat(contributeAmt);
                                if (Number.isFinite(amt) && amt > 0) {
                                  onContributeGoal(
                                    goal.id,
                                    roundForCurrency(amt, currency),
                                    contributeDeductAcc || undefined
                                  );
                                  setContributingGoalId(null);
                                  setContributeAmt('');
                                }
                              }}
                              className="px-3 py-1 rounded-lg text-xs font-bold bg-emerald-600 text-white"
                            >
                              Add to Goal
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setContributingGoalId(goal.id);
                            setContributeAmt('');
                            setContributeDeductAcc('');
                          }}
                          className="w-full py-1.5 rounded-xl text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 border border-emerald-500/25 transition"
                        >
                          + Contribute to Goal
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Future Costs (Sinking Funds) & Recurring Bills */}
      {activeTab === 'future' && (
        <div className="space-y-6">
          {/* Future Costs / Sinking Funds */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <CalendarClock className="w-5 h-5 text-amber-500" />
                  <span>Future Costs & Sinking Funds (आगामी खर्चहरू)</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Plan upcoming irregular expenses (flights, tuition, renewals, festivals) with auto monthly/daily set-aside math and 1-click conversion when paid.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddFuture((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-crimson-600 hover:bg-crimson-700 text-white transition"
              >
                <Plus className="w-4 h-4" />
                <span>{showAddFuture ? 'Close' : 'Add Future Cost'}</span>
              </button>
            </div>

            {showAddFuture && (
              <form
                onSubmit={handleCreateFutureCost}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                <input
                  type="text"
                  required
                  value={fcTitle}
                  onChange={(e) => setFcTitle(e.target.value)}
                  placeholder="Title (e.g., Flight Ticket / Visa Fee)"
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="any"
                  required
                  value={fcAmount}
                  onChange={(e) => setFcAmount(e.target.value)}
                  placeholder={`Estimated Cost (${currencyMeta.symbol})`}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <select
                  value={fcCategory}
                  onChange={(e) => setFcCategory(e.target.value)}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                >
                  {expenseCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">
                    Target Date ({formatCalendarDate(fcDate, calendar)})
                  </label>
                  <CalendarDateInput
                    calendar={calendar}
                    required
                    value={fcDate}
                    onChange={setFcDate}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">
                    Priority
                  </label>
                  <select
                    value={fcPriority}
                    onChange={(e) =>
                      setFcPriority(e.target.value as 'must-have' | 'optional')
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="must-have">Must-Have</option>
                    <option value="optional">Optional</option>
                  </select>
                </div>
                <div className="flex items-end gap-2">
                  <input
                    type="text"
                    value={fcNotes}
                    onChange={(e) => setFcNotes(e.target.value)}
                    placeholder="Notes (optional)"
                    className="flex-1 px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white"
                  >
                    Add
                  </button>
                </div>
              </form>
            )}

            {activeFutureCosts.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">
                No upcoming future costs planned.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {activeFutureCosts.map((fc) => {
                  const sf = calculateSinkingFund(
                    fc.estimatedAmount,
                    fc.targetDate,
                    todayISO
                  );
                  return (
                    <div
                      key={fc.id}
                      className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                fc.priority === 'must-have'
                                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                  : 'bg-sky-500/10 text-sky-600 dark:text-sky-400'
                              }`}
                            >
                              {fc.priority}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {fc.category}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                            {fc.title}
                          </h4>
                          {fc.notes && (
                            <p className="text-[11px] text-slate-400">{fc.notes}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteFutureCost(fc.id)}
                          className="p-1 text-slate-400 hover:text-rose-500"
                          title="Delete future cost"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="text-lg font-extrabold text-slate-900 dark:text-white">
                          {formatCurrency(fc.estimatedAmount, currency, {
                            privacyMode,
                          })}
                        </span>
                        <span
                          className={`font-semibold ${
                            sf.isOverdue
                              ? 'text-rose-500'
                              : sf.daysRemaining <= 14
                              ? 'text-amber-500'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {formatCalendarDate(fc.targetDate, calendar)} •{' '}
                          {sf.isOverdue
                            ? `Overdue ${Math.abs(sf.daysRemaining)}d`
                            : sf.daysRemaining === 0
                            ? 'Due Today'
                            : `In ${sf.daysRemaining}d`}
                        </span>
                      </div>

                      {/* Sinking Fund Set-Aside Math */}
                      <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] font-semibold text-amber-800 dark:text-amber-200 flex items-center justify-between">
                        <span>Sinking Fund Set-Aside:</span>
                        <span>
                          {formatCurrency(sf.perMonth, currency, { privacyMode })}
                          /mo •{' '}
                          {formatCurrency(sf.perDay, currency, { privacyMode })}
                          /day
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onConvertFutureCostToPaid(fc.id)}
                        className="w-full py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition flex items-center justify-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Mark as Paid & Log Expense</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {paidFutureCosts.length > 0 && (
              <div className="pt-2 text-xs text-slate-400">
                Completed Future Costs ({paidFutureCosts.length}):{' '}
                {paidFutureCosts.map((f) => f.title).join(', ')}
              </div>
            )}
          </div>

          {/* Recurring Bills & Subscriptions */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Repeat className="w-5 h-5 text-crimson-500" />
                  <span>Recurring Bills & Subscriptions (मासिक बिलहरू)</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Track fixed monthly obligations and log them in 1 tap for the current salary cycle.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddBill((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-800 text-white border border-slate-700 transition"
              >
                <Plus className="w-4 h-4" />
                <span>{showAddBill ? 'Close' : 'Add Recurring Bill'}</span>
              </button>
            </div>

            {showAddBill && (
              <form
                onSubmit={handleCreateBill}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-5 gap-2.5"
              >
                <input
                  type="text"
                  required
                  value={billTitle}
                  onChange={(e) => setBillTitle(e.target.value)}
                  placeholder="Bill (e.g., Netflix / Rent)"
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="any"
                  required
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  placeholder={`Amount (${currencyMeta.symbol})`}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <select
                  value={billCategory}
                  onChange={(e) => setBillCategory(e.target.value)}
                  className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                >
                  {expenseCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  max="31"
                  required
                  value={billDueDay}
                  onChange={(e) => setBillDueDay(e.target.value)}
                  placeholder="Due day (1-31)"
                  className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={billNotes}
                    onChange={(e) => setBillNotes(e.target.value)}
                    placeholder="Note"
                    className="flex-1 px-2.5 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {recurringBills.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">
                No recurring bills added yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recurringBills.map((bill) => {
                  const isPaidThisCycle =
                    bill.lastPaidCycleStartISO === cycleWindow.startISO;
                  return (
                    <div
                      key={bill.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {bill.title}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                            Due Day {bill.dueDay}
                          </span>
                          {isPaidThisCycle && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="w-3 h-3" />
                              Paid This Cycle
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {bill.category}
                          {bill.notes ? ` • ${bill.notes}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {formatCurrency(bill.amount, currency, { privacyMode })}
                        </span>
                        {!isPaidThisCycle && (
                          <button
                            type="button"
                            onClick={() => onPayRecurringBillThisCycle(bill.id)}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-crimson-600 hover:bg-crimson-700 text-white transition"
                          >
                            Mark Paid This Cycle
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteRecurringBill(bill.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-500"
                          title="Delete recurring bill"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Wishlist with Impulse Cool-Down Guard */}
      {activeTab === 'wishlist' && (
        <div className="space-y-5">
          {/* Impulse Saved Trophy Strip */}
          <div className="rounded-2xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-cyan-500/10 border border-emerald-500/30 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Money Saved by Resisting Impulse Buys
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Wait out the cool-down timer before buying. Skip items you realize you don&apos;t need!
                </p>
              </div>
            </div>
            <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {formatCurrency(impulseSavedTotal, currency, { privacyMode })}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <span>Personal Wishlist & Cool-Down Timer (इच्छा सूची)</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddWish((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-crimson-600 hover:bg-crimson-700 text-white transition"
              >
                <Plus className="w-4 h-4" />
                <span>{showAddWish ? 'Close' : 'Add to Wishlist'}</span>
              </button>
            </div>

            {showAddWish && (
              <form
                onSubmit={handleCreateWishlist}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                <input
                  type="text"
                  required
                  value={wishTitle}
                  onChange={(e) => setWishTitle(e.target.value)}
                  placeholder="Item you want to buy"
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="any"
                  required
                  value={wishPrice}
                  onChange={(e) => setWishPrice(e.target.value)}
                  placeholder={`Price (${currencyMeta.symbol})`}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <select
                  value={wishCooldown}
                  onChange={(e) => setWishCooldown(e.target.value)}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                >
                  <option value="7">7-Day Cool-Down</option>
                  <option value="14">14-Day Cool-Down</option>
                  <option value="30">30-Day Cool-Down</option>
                </select>
                <select
                  value={wishCategory}
                  onChange={(e) => setWishCategory(e.target.value)}
                  className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                >
                  {expenseCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="url"
                  value={wishUrl}
                  onChange={(e) => setWishUrl(e.target.value)}
                  placeholder="Product link (optional)"
                  className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={wishNotes}
                    onChange={(e) => setWishNotes(e.target.value)}
                    placeholder="Why do I want it?"
                    className="flex-1 px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {activeWishlist.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">
                Your wishlist is empty. Drop impulsive wants here first to give yourself a cooling-off period!
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeWishlist.map((item) => {
                  const elapsed = Math.max(0, diffDaysMidnight(item.addedDate, todayISO));
                  const waitLeft = Math.max(0, item.cooldownDays - elapsed);
                  const pct = Math.min(100, (elapsed / Math.max(1, item.cooldownDays)) * 100);
                  const ready = waitLeft === 0;

                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                              {item.title}
                            </h4>
                            {item.url && (
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-crimson-500 hover:underline"
                                title="Open link"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400">
                            Added {formatCalendarDate(item.addedDate, calendar)} • {item.category}
                          </p>
                          {item.notes && (
                            <p className="text-xs text-slate-500 dark:text-slate-300 mt-1">
                              {item.notes}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteWishlistItem(item.id)}
                          className="p-1 text-slate-400 hover:text-rose-500"
                          title="Remove from wishlist"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="text-lg font-extrabold text-slate-900 dark:text-white">
                          {formatCurrency(item.estimatedPrice, currency, {
                            privacyMode,
                          })}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-bold px-2.5 py-0.5 rounded-full text-[11px] ${
                            ready
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          {ready
                            ? 'Cool-down Complete!'
                            : `Wait ${waitLeft} more ${waitLeft === 1 ? 'day' : 'days'}`}
                        </span>
                      </div>

                      <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            ready ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onPromoteWishlistToFutureCost(item.id)}
                          className="py-1.5 px-2 rounded-xl text-[11px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/20 flex items-center justify-center gap-1"
                        >
                          <ArrowRight className="w-3 h-3" />
                          <span>Future Cost</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onBuyWishlistItem(item.id)}
                          className="py-1.5 px-2 rounded-xl text-[11px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-white hover:opacity-90"
                        >
                          Bought It
                        </button>
                        <button
                          type="button"
                          onClick={() => onResistWishlistItem(item.id)}
                          className="py-1.5 px-2 rounded-xl text-[11px] font-bold bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                          Skip & Save!
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {archivedWishlist.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowWishHistory((p) => !p)}
                  className="text-xs font-semibold text-slate-500 hover:text-crimson-500"
                >
                  {showWishHistory ? 'Hide' : 'Show'} Past Decisions ({archivedWishlist.length})
                </button>
                {showWishHistory && (
                  <div className="mt-2 space-y-1.5">
                    {archivedWishlist.map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/50"
                      >
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {w.title} ({formatCurrency(w.estimatedPrice, currency, { privacyMode })})
                        </span>
                        <span className="text-[11px] font-bold uppercase text-slate-400">
                          {w.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
