export type CurrencyCode = 'NPR' | 'KRW';
export type CalendarMode = 'AD' | 'BS';
export type ThemeMode = 'light' | 'dark';
export type TransactionType = 'expense' | 'income' | 'credit';
export type CreditDirection = 'payable' | 'receivable';
export type CreditTerm = 'short-term' | 'long-term';
export type FilterTab = 'all' | 'expense' | 'income' | 'credit';
export type ActiveView =
  | 'dashboard'
  | 'savings'
  | 'notes'
  | 'credit'
  | 'insights'
  | 'settings';
export type AccentColor = 'crimson' | 'emerald' | 'indigo' | 'amber' | 'violet' | 'teal';

export interface CustomCategory {
  id: string;
  name: string;
  nepaliName?: string;
  type: 'expense' | 'income' | 'both';
  color: string;
}

export interface QuickShortcut {
  id: string;
  label: string;
  emoji: string;
  amount: number;
  category: string;
  type: 'expense' | 'income';
  accountId?: string;
}

export interface DashboardWidgetsConfig {
  showCountdown: boolean;
  showQuickShortcuts: boolean;
  showScratchpad: boolean;
  showDailyCheckIn: boolean;
}

export interface PersonalCountdown {
  enabled: boolean;
  title: string;
  emoji: string;
  targetDate: string; // YYYY-MM-DD
}

export type SavingsAccountType =
  | 'cash'
  | 'bank'
  | 'wallet'
  | 'emergency'
  | 'investment'
  | 'other';

export interface SavingsAccount {
  id: string;
  name: string;
  accountType: SavingsAccountType;
  balance: number;
  note?: string;
  updatedAt: string; // YYYY-MM-DD
}

export interface SavingsGoal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate?: string; // YYYY-MM-DD
  emoji?: string;
  linkedAccountId?: string;
  createdAt: string;
}

export interface FutureCost {
  id: string;
  title: string;
  estimatedAmount: number;
  targetDate: string; // YYYY-MM-DD
  category: string;
  priority: 'must-have' | 'optional';
  status: 'upcoming' | 'paid';
  notes?: string;
  linkedTransactionId?: string;
  createdAt: string;
}

export interface RecurringBill {
  id: string;
  title: string;
  amount: number;
  category: string;
  dueDay: number; // 1 - 31
  lastPaidCycleStartISO?: string;
  notes?: string;
}

export interface WishlistItem {
  id: string;
  title: string;
  estimatedPrice: number;
  category: string;
  cooldownDays: number; // e.g., 7, 14, 30
  addedDate: string; // YYYY-MM-DD
  url?: string;
  notes?: string;
  status: 'cooling' | 'promoted' | 'bought' | 'resisted';
}

export type NoteTag = 'Personal' | 'Finance' | 'Shopping' | 'Ideas' | 'Reminders';
export type NoteColor = 'slate' | 'amber' | 'emerald' | 'rose' | 'sky' | 'violet';

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface PersonalNote {
  id: string;
  title: string;
  kind: 'text' | 'checklist';
  body: string;
  checklist: ChecklistItem[];
  tag: NoteTag;
  color: NoteColor;
  pinned: boolean;
  isSensitive?: boolean;
  linkedDate?: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export type MoodType = 'great' | 'good' | 'neutral' | 'stressed' | 'tired';

export interface DailyCheckIn {
  date: string; // YYYY-MM-DD
  mood: MoodType;
  reflection: string;
  updatedAt: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  date: string; // YYYY-MM-DD (AD normalized)
  accountId?: string;
  creditDirection?: CreditDirection;
  creditTerm?: CreditTerm;
  partyName?: string;
  dueDate?: string; // YYYY-MM-DD
  linkedCreditId?: string;
  isCreditSettlement?: boolean;
  createdAt: string;
}

export interface CreditPaymentRecord {
  id: string;
  amount: number;
  date: string; // YYYY-MM-DD
  note?: string;
  linkedSettlementTxId?: string;
}

export interface CreditItem {
  id: string;
  direction: CreditDirection; // 'payable' (To Pay) | 'receivable' (To Receive)
  creditTerm?: CreditTerm; // defaults to 'short-term' when omitted
  partyName: string;
  description: string;
  totalAmount: number;
  paidAmount: number;
  category: string;
  createdAt: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  status: 'pending' | 'partial' | 'settled';
  payments: CreditPaymentRecord[];
  linkedTransactionId?: string;
}

export interface PlannerCategoryEstimate {
  category: string;
  estimatedAmount: number;
}

export interface KharchaPlan {
  expectedMonthlyIncome: number;
  categoryEstimates: PlannerCategoryEstimate[];
}

export interface AppSettings {
  currency: CurrencyCode;
  calendar: CalendarMode;
  theme: ThemeMode;
  salaryCycleDay: number; // 1 - 31
  monthlyBudgetLimit: number;
  exchangeRatesToNPR: Record<CurrencyCode, number>;
  profileName: string;
  personalMotto: string;
  accentColor: AccentColor;
  privacyMode: boolean;
  pinHash: string | null;
  visibleCurrencies: CurrencyCode[];
  customCategories: CustomCategory[];
  quickShortcuts: QuickShortcut[];
  countdown: PersonalCountdown;
  quickScratchpad: string;
  onboardingComplete: boolean;
  showHeaderQuickSwitchers: boolean;
  autoPrivacyOnLaunch: boolean;
  dashboardWidgets: DashboardWidgetsConfig;
  lastBackupAt?: string | null;
}

export interface MeroKhataBackup {
  app: 'mero-khata';
  version: number;
  exportedAt: string;
  settings: AppSettings;
  transactions: Transaction[];
  creditLedger: CreditItem[];
  kharchaPlan: KharchaPlan;
  savingsAccounts?: SavingsAccount[];
  savingsGoals?: SavingsGoal[];
  futureCosts?: FutureCost[];
  recurringBills?: RecurringBill[];
  wishlist?: WishlistItem[];
  notes?: PersonalNote[];
  dailyCheckIns?: DailyCheckIn[];
  impulseSavedTotal?: number;
}

export interface SmartParseResult {
  type: TransactionType;
  rawAmount: number;
  detectedCurrency: CurrencyCode;
  convertedAmount: number;
  wasConverted: boolean;
  category: string;
  description: string;
  date: string;
  accountId?: string;
  creditDirection?: CreditDirection;
  creditTerm?: CreditTerm;
  partyName?: string;
  dueDate?: string;
  source: 'gemini-api' | 'client-fallback';
  confidenceNote?: string;
}

export type SmartBatchAction = 'transaction' | 'credit-settlement';

export interface SmartBatchEntry {
  id: string;
  action: SmartBatchAction;
  type: TransactionType;
  rawAmount: number;
  detectedCurrency: CurrencyCode;
  convertedAmount: number;
  wasConverted: boolean;
  category: string;
  description: string;
  date: string;
  accountId?: string;
  creditDirection?: CreditDirection;
  creditTerm?: CreditTerm;
  partyName?: string;
  dueDate?: string;
  matchedCreditId?: string;
  selected: boolean;
}

export interface SmartBatchParseResult {
  entries: SmartBatchEntry[];
  source: 'gemini-api' | 'client-fallback';
}
