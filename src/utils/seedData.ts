import {
  AppSettings,
  CreditItem,
  CurrencyCode,
  DailyCheckIn,
  FutureCost,
  KharchaPlan,
  PersonalNote,
  RecurringBill,
  SavingsAccount,
  SavingsGoal,
  Transaction,
  WishlistItem,
} from '../types';
import { addDaysMidnight, toISODate } from './calendar';
import { convertCurrency, DEFAULT_RATES_TO_NPR } from './currency';

export const DEFAULT_SETTINGS: AppSettings = {
  currency: 'NPR',
  calendar: 'BS',
  theme: 'dark',
  salaryCycleDay: 1,
  monthlyBudgetLimit: 55000,
  exchangeRatesToNPR: { ...DEFAULT_RATES_TO_NPR },
  profileName: '',
  personalMotto: 'Track mindfully, save consistently',
  accentColor: 'crimson',
  privacyMode: false,
  pinHash: null,
  visibleCurrencies: ['NPR', 'KRW', 'GBP'],
  customCategories: [],
  quickShortcuts: [
    {
      id: 'qs-tea',
      label: 'Chiya / Coffee',
      emoji: '☕',
      amount: 150,
      category: 'Food & Dining',
      type: 'expense',
      accountId: 'acc-cash',
    },
    {
      id: 'qs-commute',
      label: 'Commute',
      emoji: '🚌',
      amount: 200,
      category: 'Transport',
      type: 'expense',
      accountId: 'acc-cash',
    },
    {
      id: 'qs-lunch',
      label: 'Lunch',
      emoji: '🍛',
      amount: 450,
      category: 'Food & Dining',
      type: 'expense',
      accountId: 'acc-wallet',
    },
    {
      id: 'qs-groceries',
      label: 'Groceries',
      emoji: '🛒',
      amount: 1000,
      category: 'Groceries',
      type: 'expense',
      accountId: 'acc-wallet',
    },
  ],
  countdown: {
    enabled: true,
    title: 'Next Payday / Milestone',
    emoji: '🎯',
    targetDate: toISODate(addDaysMidnight(toISODate(), 21)),
  },
  quickScratchpad: '',
  onboardingComplete: false,
  showHeaderQuickSwitchers: false,
  autoPrivacyOnLaunch: false,
  dashboardWidgets: {
    showCountdown: true,
    showQuickShortcuts: true,
    showScratchpad: true,
    showDailyCheckIn: true,
  },
  lastBackupAt: null,
};

export interface FullPersonalSeedData {
  transactions: Transaction[];
  creditLedger: CreditItem[];
  kharchaPlan: KharchaPlan;
  savingsAccounts: SavingsAccount[];
  savingsGoals: SavingsGoal[];
  futureCosts: FutureCost[];
  recurringBills: RecurringBill[];
  wishlist: WishlistItem[];
  notes: PersonalNote[];
  dailyCheckIns: DailyCheckIn[];
  impulseSavedTotal: number;
}

export function createInitialSeedData(
  todayISO: string = toISODate()
): FullPersonalSeedData {
  const d0 = todayISO;
  const d1 = toISODate(addDaysMidnight(todayISO, -1));
  const d2 = toISODate(addDaysMidnight(todayISO, -3));
  const d3 = toISODate(addDaysMidnight(todayISO, -5));
  const d4 = toISODate(addDaysMidnight(todayISO, -8));
  const d5 = toISODate(addDaysMidnight(todayISO, -10));
  const dueSoon = toISODate(addDaysMidnight(todayISO, 5));
  const dueLater = toISODate(addDaysMidnight(todayISO, 12));

  const txCredit1Id = 'tx-seed-credit-1';
  const credit1Id = 'cr-seed-1';

  const txCredit2Id = 'tx-seed-credit-2';
  const credit2Id = 'cr-seed-2';

  const transactions: Transaction[] = [
    {
      id: 'tx-seed-1',
      type: 'income',
      amount: 85000,
      category: 'Salary & Freelance',
      description: 'Monthly Tech Salary Deposit',
      date: d5,
      accountId: 'acc-bank',
      createdAt: d5,
    },
    {
      id: 'tx-seed-2',
      type: 'expense',
      amount: 16000,
      category: 'Rent & Utilities',
      description: 'Flat Rent & WorldLink Fiber Internet',
      date: d4,
      accountId: 'acc-bank',
      createdAt: d4,
    },
    {
      id: 'tx-seed-3',
      type: 'expense',
      amount: 6400,
      category: 'Groceries',
      description: 'Bhatbhateni Monthly Groceries & Tarkari',
      date: d3,
      accountId: 'acc-wallet',
      createdAt: d3,
    },
    {
      id: txCredit1Id,
      type: 'credit',
      amount: 4500,
      category: 'Udharo / Credit',
      description: 'Kirana Store Monthly Ration (उधारो)',
      date: d2,
      creditDirection: 'payable',
      partyName: 'Newa Kirana Pasal',
      dueDate: dueSoon,
      linkedCreditId: credit1Id,
      createdAt: d2,
    },
    {
      id: 'tx-seed-4',
      type: 'expense',
      amount: 2200,
      category: 'Food & Dining',
      description: 'Thakali Khana & Momo with Friends',
      date: d1,
      accountId: 'acc-cash',
      createdAt: d1,
    },
    {
      id: 'tx-seed-5',
      type: 'expense',
      amount: 1850,
      category: 'Transport',
      description: 'Scooter Petrol & Pathao Rides',
      date: d0,
      accountId: 'acc-cash',
      createdAt: d0,
    },
    {
      id: txCredit2Id,
      type: 'credit',
      amount: 8000,
      category: 'Udharo / Credit',
      description: 'Emergency Cash Lent to Suman (सापटी)',
      date: d1,
      creditDirection: 'receivable',
      partyName: 'Suman Shrestha',
      dueDate: dueLater,
      linkedCreditId: credit2Id,
      createdAt: d1,
    },
  ];

  const creditLedger: CreditItem[] = [
    {
      id: credit1Id,
      direction: 'payable',
      partyName: 'Newa Kirana Pasal',
      description: 'Kirana Store Monthly Ration (उधारो)',
      totalAmount: 4500,
      paidAmount: 1500,
      category: 'Groceries',
      createdAt: d2,
      dueDate: dueSoon,
      status: 'partial',
      payments: [
        {
          id: 'pay-seed-1',
          amount: 1500,
          date: d1,
          note: 'Initial cash advance via eSewa',
        },
      ],
      linkedTransactionId: txCredit1Id,
    },
    {
      id: credit2Id,
      direction: 'receivable',
      partyName: 'Suman Shrestha',
      description: 'Emergency Cash Lent to Suman (सापटी)',
      totalAmount: 8000,
      paidAmount: 0,
      category: 'Udharo / Credit',
      createdAt: d1,
      dueDate: dueLater,
      status: 'pending',
      payments: [],
      linkedTransactionId: txCredit2Id,
    },
  ];

  const kharchaPlan: KharchaPlan = {
    expectedMonthlyIncome: 85000,
    categoryEstimates: [
      { category: 'Rent & Utilities', estimatedAmount: 18000 },
      { category: 'Groceries', estimatedAmount: 10000 },
      { category: 'Food & Dining', estimatedAmount: 6000 },
      { category: 'Transport', estimatedAmount: 4000 },
      { category: 'Remittance & Family', estimatedAmount: 10000 },
      { category: 'Shopping', estimatedAmount: 4000 },
      { category: 'Healthcare', estimatedAmount: 2000 },
      { category: 'Entertainment', estimatedAmount: 3000 },
      { category: 'Savings & Investment', estimatedAmount: 15000 },
    ],
  };

  const savingsAccounts: SavingsAccount[] = [
    {
      id: 'acc-cash',
      name: 'Cash in Hand',
      accountType: 'cash',
      balance: 8500,
      note: 'Wallet & daily cash',
      updatedAt: d0,
    },
    {
      id: 'acc-bank',
      name: 'Primary Bank Account',
      accountType: 'bank',
      balance: 145000,
      note: 'Salary & main savings',
      updatedAt: d0,
    },
    {
      id: 'acc-wallet',
      name: 'Digital Wallet (eSewa / Card)',
      accountType: 'wallet',
      balance: 12400,
      note: 'QR payments & bills',
      updatedAt: d0,
    },
    {
      id: 'acc-emergency',
      name: 'Emergency Reserve Fund',
      accountType: 'emergency',
      balance: 200000,
      note: 'Do not touch unless urgent',
      updatedAt: d0,
    },
  ];

  const savingsGoals: SavingsGoal[] = [
    {
      id: 'goal-emergency',
      title: '6-Month Emergency Cushion',
      targetAmount: 300000,
      currentAmount: 200000,
      targetDate: toISODate(addDaysMidnight(todayISO, 120)),
      emoji: '🛡️',
      linkedAccountId: 'acc-emergency',
      createdAt: d5,
    },
    {
      id: 'goal-laptop',
      title: 'Laptop / Tech Upgrade',
      targetAmount: 140000,
      currentAmount: 48000,
      targetDate: toISODate(addDaysMidnight(todayISO, 150)),
      emoji: '💻',
      linkedAccountId: 'acc-bank',
      createdAt: d4,
    },
  ];

  const futureCosts: FutureCost[] = [
    {
      id: 'fc-flight',
      title: 'Flight Ticket & Travel Home',
      estimatedAmount: 45000,
      targetDate: toISODate(addDaysMidnight(todayISO, 75)),
      category: 'Remittance & Family',
      priority: 'must-have',
      status: 'upcoming',
      notes: 'Book early for better fare',
      createdAt: d3,
    },
    {
      id: 'fc-insurance',
      title: 'Annual Health & Bike Insurance',
      estimatedAmount: 9500,
      targetDate: toISODate(addDaysMidnight(todayISO, 18)),
      category: 'Healthcare',
      priority: 'must-have',
      status: 'upcoming',
      notes: 'Renewal due before month end',
      createdAt: d2,
    },
  ];

  const recurringBills: RecurringBill[] = [
    {
      id: 'bill-rent',
      title: 'Room Rent',
      amount: 14500,
      category: 'Rent & Utilities',
      dueDay: 5,
      notes: 'Includes water & waste',
    },
    {
      id: 'bill-wifi',
      title: 'Fiber Internet',
      amount: 1500,
      category: 'Rent & Utilities',
      dueDay: 10,
      notes: 'Monthly broadband',
    },
    {
      id: 'bill-mobile',
      title: 'Mobile Data & Calls',
      amount: 800,
      category: 'Rent & Utilities',
      dueDay: 20,
      notes: 'Monthly SIM pack',
    },
  ];

  const wishlist: WishlistItem[] = [
    {
      id: 'wish-headphones',
      title: 'Noise-Canceling Headphones',
      estimatedPrice: 18500,
      category: 'Shopping',
      cooldownDays: 7,
      addedDate: d2,
      notes: 'Wait 7 days to check if really needed for deep work',
      status: 'cooling',
    },
  ];

  const notes: PersonalNote[] = [
    {
      id: 'note-reminder',
      title: 'Monthly Financial Habits',
      kind: 'text',
      body: '1. Pay rent & internet before the 10th.\n2. Transfer 15% of income straight into Emergency Reserve.\n3. Check Udharo reminders every Sunday evening.',
      checklist: [],
      tag: 'Finance',
      color: 'amber',
      pinned: true,
      isSensitive: false,
      linkedDate: d0,
      createdAt: d4,
      updatedAt: d0,
    },
    {
      id: 'note-checklist',
      title: 'Weekend Grocery & Home List',
      kind: 'checklist',
      body: '',
      checklist: [
        { id: 'chk-1', text: 'Fresh vegetables & fruits', done: true },
        { id: 'chk-2', text: 'Cooking oil & lentils', done: false },
        { id: 'chk-3', text: 'Coffee beans / Tea leaves', done: false },
      ],
      tag: 'Shopping',
      color: 'emerald',
      pinned: false,
      isSensitive: false,
      createdAt: d1,
      updatedAt: d0,
    },
  ];

  const dailyCheckIns: DailyCheckIn[] = [
    {
      date: d1,
      mood: 'good',
      reflection: 'Cooked dinner at home instead of ordering takeout.',
      updatedAt: d1,
    },
  ];

  return {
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
    impulseSavedTotal: 0,
  };
}

export function createCleanEmptyData(): FullPersonalSeedData {
  return {
    transactions: [],
    creditLedger: [],
    kharchaPlan: {
      expectedMonthlyIncome: 0,
      categoryEstimates: [],
    },
    savingsAccounts: [],
    savingsGoals: [],
    futureCosts: [],
    recurringBills: [],
    wishlist: [],
    notes: [],
    dailyCheckIns: [],
    impulseSavedTotal: 0,
  };
}

/**
 * Converts a freshly created NPR seed dataset into the chosen onboarding currency
 * cleanly in a single pass without double-conversion.
 */
export function convertSeedDataCurrency(
  seed: FullPersonalSeedData,
  targetCurrency: CurrencyCode,
  rates: Record<CurrencyCode, number> = DEFAULT_RATES_TO_NPR
): FullPersonalSeedData {
  if (targetCurrency === 'NPR') return seed;
  const conv = (val: number) =>
    convertCurrency(val, 'NPR', targetCurrency, rates);

  return {
    transactions: seed.transactions.map((tx) => ({
      ...tx,
      amount: conv(tx.amount),
    })),
    creditLedger: seed.creditLedger.map((cr) => ({
      ...cr,
      totalAmount: conv(cr.totalAmount),
      paidAmount: conv(cr.paidAmount),
      payments: cr.payments.map((p) => ({
        ...p,
        amount: conv(p.amount),
      })),
    })),
    kharchaPlan: {
      expectedMonthlyIncome: conv(seed.kharchaPlan.expectedMonthlyIncome),
      categoryEstimates: seed.kharchaPlan.categoryEstimates.map((est) => ({
        ...est,
        estimatedAmount: conv(est.estimatedAmount),
      })),
    },
    savingsAccounts: seed.savingsAccounts.map((acc) => ({
      ...acc,
      balance: conv(acc.balance),
    })),
    savingsGoals: seed.savingsGoals.map((goal) => ({
      ...goal,
      targetAmount: conv(goal.targetAmount),
      currentAmount: conv(goal.currentAmount),
    })),
    futureCosts: seed.futureCosts.map((fc) => ({
      ...fc,
      estimatedAmount: conv(fc.estimatedAmount),
    })),
    recurringBills: seed.recurringBills.map((bill) => ({
      ...bill,
      amount: conv(bill.amount),
    })),
    wishlist: seed.wishlist.map((w) => ({
      ...w,
      estimatedPrice: conv(w.estimatedPrice),
    })),
    notes: seed.notes,
    dailyCheckIns: seed.dailyCheckIns,
    impulseSavedTotal: conv(seed.impulseSavedTotal),
  };
}
