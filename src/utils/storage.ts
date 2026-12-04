import {
  AppSettings,
  CreditItem,
  CurrencyCode,
  DailyCheckIn,
  FutureCost,
  KharchaPlan,
  MeroKhataBackup,
  PersonalNote,
  RecurringBill,
  SavingsAccount,
  SavingsGoal,
  Transaction,
  WishlistItem,
} from '../types';
import { toISODate } from './calendar';
import { createInitialSeedData, DEFAULT_SETTINGS } from './seedData';

export const STORAGE_KEY = 'mero_khata_v1_state';
export const AUTO_SNAPSHOTS_KEY = 'mero_khata_auto_snapshots';
export const QUARANTINE_RAW_KEY = 'mero_khata_quarantined_raw';
export const BACKUP_REMINDER_SNOOZE_KEY = 'mero_khata_backup_reminder_snooze';
export const CURRENT_SCHEMA_VERSION = 2;

const IDB_NAME = 'mero_khata_vault_db';
const IDB_VERSION = 1;
const IDB_STORE = 'kv';
const IDB_PRIMARY_KEY = 'primary_state';
const IDB_SNAPSHOTS_KEY = 'snapshots';
const MAX_AUTO_SNAPSHOTS = 5;

export interface StoredAppState {
  schemaVersion: number;
  updatedAt?: string;
  settings: AppSettings;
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

export type SnapshotReason =
  | 'pre-migration'
  | 'pre-restore'
  | 'pre-reset'
  | 'daily-auto'
  | 'manual-checkpoint';

export interface AutoSnapshot {
  id: string;
  createdAt: string;
  reason: SnapshotReason;
  label: string;
  txCount: number;
  currency: CurrencyCode;
  state: StoredAppState;
}

export interface StorageHealth {
  persistentSupported: boolean;
  persisted: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
  idbAvailable: boolean;
  hasQuarantinedData: boolean;
  schemaVersion: number;
}

export interface InitialLoadResult {
  state: StoredAppState;
  source: 'localStorage' | 'fresh' | 'corrupt-fallback';
  didMigrate: boolean;
  fromVersion?: number;
  hadCorruptPrimary: boolean;
}

export interface QuarantinedRawPayload {
  quarantinedAt: string;
  raw: string;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function safeLocalStorageGet(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeLocalStorageSet(key: string, value: string): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeLocalStorageRemove(key: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(key);
  } catch {
    // Ignore storage removal errors
  }
}

export function mergeSettingsWithDefaults(
  partial?: Partial<AppSettings>,
  isExistingStorage = false
): AppSettings {
  const s = (partial || {}) as Partial<AppSettings> & {
    currency?: string;
    visibleCurrencies?: string[];
  };
  const sanitizedCurrency: CurrencyCode =
    s.currency === 'KRW' || s.currency === 'NPR'
      ? s.currency
      : DEFAULT_SETTINGS.currency;

  const sanitizedVisible: CurrencyCode[] = Array.isArray(s.visibleCurrencies)
    ? s.visibleCurrencies.filter(
        (c): c is CurrencyCode => c === 'NPR' || c === 'KRW'
      )
    : [];

  const rawRates = (s.exchangeRatesToNPR || {}) as Partial<
    Record<string, number>
  >;

  return {
    ...DEFAULT_SETTINGS,
    ...s,
    currency: sanitizedCurrency,
    onboardingComplete:
      typeof s.onboardingComplete === 'boolean'
        ? s.onboardingComplete
        : isExistingStorage,
    showHeaderQuickSwitchers:
      typeof s.showHeaderQuickSwitchers === 'boolean'
        ? s.showHeaderQuickSwitchers
        : DEFAULT_SETTINGS.showHeaderQuickSwitchers,
    autoPrivacyOnLaunch:
      typeof s.autoPrivacyOnLaunch === 'boolean'
        ? s.autoPrivacyOnLaunch
        : DEFAULT_SETTINGS.autoPrivacyOnLaunch,
    dashboardWidgets: s.dashboardWidgets
      ? { ...DEFAULT_SETTINGS.dashboardWidgets, ...s.dashboardWidgets }
      : { ...DEFAULT_SETTINGS.dashboardWidgets },
    exchangeRatesToNPR: {
      NPR: 1,
      KRW:
        typeof rawRates.KRW === 'number' &&
        Number.isFinite(rawRates.KRW) &&
        rawRates.KRW > 0
          ? rawRates.KRW
          : DEFAULT_SETTINGS.exchangeRatesToNPR.KRW,
    },
    visibleCurrencies:
      sanitizedVisible.length > 0
        ? Array.from(new Set(sanitizedVisible))
        : DEFAULT_SETTINGS.visibleCurrencies,
    customCategories: Array.isArray(s.customCategories)
      ? s.customCategories
      : DEFAULT_SETTINGS.customCategories,
    quickShortcuts: Array.isArray(s.quickShortcuts)
      ? s.quickShortcuts
      : DEFAULT_SETTINGS.quickShortcuts,
    countdown: s.countdown
      ? { ...DEFAULT_SETTINGS.countdown, ...s.countdown }
      : DEFAULT_SETTINGS.countdown,
  };
}

export function createFreshSeedAppState(): StoredAppState {
  const seed = createInitialSeedData();
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    settings: mergeSettingsWithDefaults(undefined, false),
    ...seed,
  };
}

export function migrateRawState(
  parsed: unknown,
  applyAutoPrivacy = false
): { state: StoredAppState; didMigrate: boolean; fromVersion: number } | null {
  if (!isPlainObject(parsed)) return null;

  const hasSettingsObject = isPlainObject(parsed.settings);
  const hasAnyPrimaryArray =
    Array.isArray(parsed.transactions) ||
    Array.isArray(parsed.creditLedger) ||
    Array.isArray(parsed.savingsAccounts) ||
    Array.isArray(parsed.notes);

  if (!hasSettingsObject && !hasAnyPrimaryArray) {
    return null;
  }

  const fromVersion =
    typeof parsed.schemaVersion === 'number' &&
    Number.isFinite(parsed.schemaVersion)
      ? parsed.schemaVersion
      : 1;

  const rawSettings = hasSettingsObject
    ? (parsed.settings as Partial<AppSettings>)
    : undefined;
  const mergedSettings = mergeSettingsWithDefaults(rawSettings, true);
  if (applyAutoPrivacy && mergedSettings.autoPrivacyOnLaunch) {
    mergedSettings.privacyMode = true;
  }

  const rawPlan = isPlainObject(parsed.kharchaPlan) ? parsed.kharchaPlan : null;
  const kharchaPlan: KharchaPlan = rawPlan
    ? {
        expectedMonthlyIncome:
          typeof rawPlan.expectedMonthlyIncome === 'number' &&
          Number.isFinite(rawPlan.expectedMonthlyIncome)
            ? rawPlan.expectedMonthlyIncome
            : 0,
        categoryEstimates: Array.isArray(rawPlan.categoryEstimates)
          ? (rawPlan.categoryEstimates as KharchaPlan['categoryEstimates'])
          : [],
      }
    : { expectedMonthlyIncome: 0, categoryEstimates: [] };

  const state: StoredAppState = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updatedAt:
      typeof parsed.updatedAt === 'string' && parsed.updatedAt
        ? parsed.updatedAt
        : new Date().toISOString(),
    settings: mergedSettings,
    transactions: Array.isArray(parsed.transactions)
      ? (parsed.transactions as Transaction[])
      : [],
    creditLedger: Array.isArray(parsed.creditLedger)
      ? (parsed.creditLedger as CreditItem[])
      : [],
    kharchaPlan,
    savingsAccounts: Array.isArray(parsed.savingsAccounts)
      ? (parsed.savingsAccounts as SavingsAccount[])
      : [],
    savingsGoals: Array.isArray(parsed.savingsGoals)
      ? (parsed.savingsGoals as SavingsGoal[])
      : [],
    futureCosts: Array.isArray(parsed.futureCosts)
      ? (parsed.futureCosts as FutureCost[])
      : [],
    recurringBills: Array.isArray(parsed.recurringBills)
      ? (parsed.recurringBills as RecurringBill[])
      : [],
    wishlist: Array.isArray(parsed.wishlist)
      ? (parsed.wishlist as WishlistItem[])
      : [],
    notes: Array.isArray(parsed.notes) ? (parsed.notes as PersonalNote[]) : [],
    dailyCheckIns: Array.isArray(parsed.dailyCheckIns)
      ? (parsed.dailyCheckIns as DailyCheckIn[])
      : [],
    impulseSavedTotal:
      typeof parsed.impulseSavedTotal === 'number' &&
      Number.isFinite(parsed.impulseSavedTotal)
        ? parsed.impulseSavedTotal
        : 0,
  };

  return {
    state,
    didMigrate: fromVersion < CURRENT_SCHEMA_VERSION,
    fromVersion,
  };
}

export function getQuarantinedRaw(): QuarantinedRawPayload | null {
  const raw = safeLocalStorageGet(QUARANTINE_RAW_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<QuarantinedRawPayload>;
    if (typeof parsed.raw === 'string') {
      return {
        quarantinedAt:
          typeof parsed.quarantinedAt === 'string'
            ? parsed.quarantinedAt
            : new Date().toISOString(),
        raw: parsed.raw,
      };
    }
  } catch {
    return {
      quarantinedAt: new Date().toISOString(),
      raw,
    };
  }
  return null;
}

export function clearQuarantinedRaw(): void {
  safeLocalStorageRemove(QUARANTINE_RAW_KEY);
}

function quarantineCorruptRaw(raw: string): void {
  const payload: QuarantinedRawPayload = {
    quarantinedAt: new Date().toISOString(),
    raw,
  };
  safeLocalStorageSet(QUARANTINE_RAW_KEY, JSON.stringify(payload));
}

function openVaultDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut(key: string, value: unknown): Promise<boolean> {
  const db = await openVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as T | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function writeStateToIdbVault(
  state: StoredAppState
): Promise<boolean> {
  const payload: StoredAppState = {
    ...state,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updatedAt: state.updatedAt || new Date().toISOString(),
  };
  return idbPut(IDB_PRIMARY_KEY, payload);
}

export async function readStateFromIdbVault(): Promise<StoredAppState | null> {
  const raw = await idbGet<unknown>(IDB_PRIMARY_KEY);
  if (!raw) return null;
  const migrated = migrateRawState(raw, false);
  return migrated ? migrated.state : null;
}

export async function writeSnapshotsToIdbVault(
  snapshots: AutoSnapshot[]
): Promise<boolean> {
  return idbPut(IDB_SNAPSHOTS_KEY, snapshots);
}

export async function readSnapshotsFromIdbVault(): Promise<AutoSnapshot[]> {
  const raw = await idbGet<unknown>(IDB_SNAPSHOTS_KEY);
  if (!Array.isArray(raw)) return [];
  return sanitizeSnapshotList(raw);
}

function sanitizeSnapshotList(list: unknown[]): AutoSnapshot[] {
  const valid: AutoSnapshot[] = [];
  for (const item of list) {
    if (!isPlainObject(item)) continue;
    const migrated = migrateRawState(item.state, false);
    if (!migrated) continue;
    valid.push({
      id: typeof item.id === 'string' ? item.id : `snap-${Date.now()}`,
      createdAt:
        typeof item.createdAt === 'string'
          ? item.createdAt
          : new Date().toISOString(),
      reason:
        typeof item.reason === 'string'
          ? (item.reason as SnapshotReason)
          : 'manual-checkpoint',
      label: typeof item.label === 'string' ? item.label : 'Saved Checkpoint',
      txCount:
        typeof item.txCount === 'number'
          ? item.txCount
          : migrated.state.transactions.length,
      currency:
        typeof item.currency === 'string'
          ? (item.currency as CurrencyCode)
          : migrated.state.settings.currency,
      state: migrated.state,
    });
  }
  return valid.sort((a, b) =>
    a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0
  );
}

export function listAutoSnapshots(): AutoSnapshot[] {
  const raw = safeLocalStorageGet(AUTO_SNAPSHOTS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sanitizeSnapshotList(parsed);
  } catch {
    return [];
  }
}

function persistSnapshotsList(snapshots: AutoSnapshot[]): AutoSnapshot[] {
  // Retry with progressively fewer snapshots if storage quota is tight
  const limits = [snapshots.length, 3, 2, 1];
  for (const limit of limits) {
    const sliced = snapshots.slice(0, limit);
    if (safeLocalStorageSet(AUTO_SNAPSHOTS_KEY, JSON.stringify(sliced))) {
      void writeSnapshotsToIdbVault(sliced);
      return sliced;
    }
  }
  void writeSnapshotsToIdbVault(snapshots);
  return snapshots;
}

export function saveAutoSnapshot(
  state: StoredAppState,
  reason: SnapshotReason,
  label: string
): AutoSnapshot[] {
  const existing = listAutoSnapshots();
  const today = toISODate();

  if (reason === 'daily-auto') {
    const alreadySavedToday = existing.some(
      (s) => s.reason === 'daily-auto' && s.createdAt.slice(0, 10) === today
    );
    if (alreadySavedToday) {
      return existing;
    }
  }

  const normalizedState: StoredAppState = {
    ...state,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };

  const snapshot: AutoSnapshot = {
    id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    reason,
    label,
    txCount: normalizedState.transactions.length,
    currency: normalizedState.settings.currency,
    state: JSON.parse(JSON.stringify(normalizedState)) as StoredAppState,
  };

  const next = [snapshot, ...existing].slice(0, MAX_AUTO_SNAPSHOTS);
  return persistSnapshotsList(next);
}

export function deleteAutoSnapshot(snapshotId: string): AutoSnapshot[] {
  const existing = listAutoSnapshots();
  const next = existing.filter((s) => s.id !== snapshotId);
  return persistSnapshotsList(next);
}

export function loadInitialStateSafe(): InitialLoadResult {
  const raw = safeLocalStorageGet(STORAGE_KEY);
  if (raw === null) {
    return {
      state: createFreshSeedAppState(),
      source: 'fresh',
      didMigrate: false,
      hadCorruptPrimary: false,
    };
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    const prePrivacy = migrateRawState(parsed, false);
    const forRuntime = migrateRawState(parsed, true);

    if (forRuntime && prePrivacy) {
      if (forRuntime.didMigrate) {
        saveAutoSnapshot(
          prePrivacy.state,
          'pre-migration',
          `Auto-backup before v${forRuntime.fromVersion} -> v${CURRENT_SCHEMA_VERSION} update`
        );
      }
      return {
        state: forRuntime.state,
        source: 'localStorage',
        didMigrate: forRuntime.didMigrate,
        fromVersion: forRuntime.fromVersion,
        hadCorruptPrimary: false,
      };
    }

    // Valid JSON, but unrecognized/corrupted schema -> quarantine before falling back
    if (raw.trim().length > 0) {
      quarantineCorruptRaw(raw);
    }
    return {
      state: createFreshSeedAppState(),
      source: 'corrupt-fallback',
      didMigrate: false,
      hadCorruptPrimary: true,
    };
  } catch {
    if (raw.trim().length > 0) {
      quarantineCorruptRaw(raw);
    }
    return {
      state: createFreshSeedAppState(),
      source: 'corrupt-fallback',
      didMigrate: false,
      hadCorruptPrimary: true,
    };
  }
}

export function persistPrimaryToLocalStorage(state: StoredAppState): boolean {
  const payload: StoredAppState = {
    ...state,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
  };
  return safeLocalStorageSet(STORAGE_KEY, JSON.stringify(payload));
}

export async function requestPersistentStorage(): Promise<StorageHealth> {
  const idbAvailable = typeof indexedDB !== 'undefined';
  const hasQuarantinedData = Boolean(getQuarantinedRaw());
  let persistentSupported = false;
  let persisted = false;
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;

  try {
    if (typeof navigator !== 'undefined' && navigator.storage) {
      persistentSupported =
        typeof navigator.storage.persisted === 'function' ||
        typeof navigator.storage.persist === 'function';

      if (typeof navigator.storage.persisted === 'function') {
        persisted = await navigator.storage.persisted();
      }
      if (!persisted && typeof navigator.storage.persist === 'function') {
        persisted = await navigator.storage.persist();
      }
      if (typeof navigator.storage.estimate === 'function') {
        const estimate = await navigator.storage.estimate();
        if (typeof estimate.usage === 'number') usageBytes = estimate.usage;
        if (typeof estimate.quota === 'number') quotaBytes = estimate.quota;
      }
    }
  } catch {
    // Browser denied or does not support storage persistence API
  }

  return {
    persistentSupported,
    persisted,
    usageBytes,
    quotaBytes,
    idbAvailable,
    hasQuarantinedData,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };
}

export function buildBackupPayload(
  state: StoredAppState,
  exportedDateISO: string
): MeroKhataBackup {
  const updatedSettings: AppSettings = {
    ...state.settings,
    lastBackupAt: exportedDateISO,
  };
  return {
    app: 'mero-khata',
    version: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    settings: updatedSettings,
    transactions: state.transactions,
    creditLedger: state.creditLedger,
    kharchaPlan: state.kharchaPlan,
    savingsAccounts: state.savingsAccounts,
    savingsGoals: state.savingsGoals,
    futureCosts: state.futureCosts,
    recurringBills: state.recurringBills,
    wishlist: state.wishlist,
    notes: state.notes,
    dailyCheckIns: state.dailyCheckIns,
    impulseSavedTotal: state.impulseSavedTotal,
  };
}

export function parseBackupJson(rawText: string): MeroKhataBackup {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Backup JSON is empty.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('Invalid JSON syntax. Please check the pasted text or file.');
  }

  if (!isPlainObject(parsed)) {
    throw new Error('Invalid Mero Khata backup structure.');
  }

  if (
    !Array.isArray(parsed.transactions) ||
    !Array.isArray(parsed.creditLedger) ||
    !isPlainObject(parsed.settings)
  ) {
    throw new Error(
      'Invalid Mero Khata JSON backup format (missing settings, transactions, or creditLedger).'
    );
  }

  return parsed as unknown as MeroKhataBackup;
}
