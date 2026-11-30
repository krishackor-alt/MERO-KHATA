import { CalendarMode, Transaction } from '../types';

const MS_PER_DAY = 86_400_000;

/**
 * Normalizes a Date or YYYY-MM-DD string to local midnight (00:00:00.000).
 * Uses UTC day delta math when computing differences to avoid DST 23h/25h drift.
 */
export function normalizeMidnight(input?: Date | string): Date {
  if (!input) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
    if (match) {
      const y = Number(match[1]);
      const m = Number(match[2]) - 1;
      const d = Number(match[3]);
      return new Date(y, m, d, 0, 0, 0, 0);
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 0, 0, 0, 0);
    }
    const fallback = new Date();
    return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate(), 0, 0, 0, 0);
  }
  return new Date(input.getFullYear(), input.getMonth(), input.getDate(), 0, 0, 0, 0);
}

export function toISODate(input?: Date | string): string {
  const d = normalizeMidnight(input);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns the exact midnight-normalized integer day difference (end - start).
 * Uses UTC midnight timestamps constructed from local Y/M/D so DST transitions never skew day counts.
 */
export function diffDaysMidnight(start: Date | string, end: Date | string): number {
  const s = normalizeMidnight(start);
  const e = normalizeMidnight(end);
  const utcStart = Date.UTC(s.getFullYear(), s.getMonth(), s.getDate());
  const utcEnd = Date.UTC(e.getFullYear(), e.getMonth(), e.getDate());
  return Math.round((utcEnd - utcStart) / MS_PER_DAY);
}

export function addDaysMidnight(date: Date | string, days: number): Date {
  const d = normalizeMidnight(date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 0, 0, 0, 0);
}

/**
 * Clamps a salary cycle day (1-31) to the actual number of days in a given (year, monthIndex).
 */
function getClampedDayInMonth(year: number, monthIndex: number, cycleDay: number): Date {
  const safeCycleDay = Math.max(1, Math.min(31, Math.round(cycleDay || 1)));
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const day = Math.min(safeCycleDay, daysInMonth);
  return new Date(year, monthIndex, day, 0, 0, 0, 0);
}

export interface SalaryCycleWindow {
  startDate: Date;
  endDate: Date;
  startISO: string;
  endISO: string;
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  cycleOffset: number;
  isCurrentCycle: boolean;
  isPastCycle: boolean;
  isFutureCycle: boolean;
}

/**
 * Calculates the salary cycle window for a custom start day (1-31 in AD, 1-32 in BS)
 * and cycleOffset (0 = current cycle containing today, -1 = previous, +1 = next)
 * with accurate midnight-normalized day counts.
 */
export function getSalaryCycleWindow(
  salaryCycleDay: number,
  cycleOffset = 0,
  referenceDate?: Date | string,
  calendarMode: CalendarMode = 'AD'
): SalaryCycleWindow {
  const today = normalizeMidnight(referenceDate);

  let startDate: Date;
  let endDate: Date;

  if (calendarMode === 'BS') {
    const todayBs = adToBs(today);
    const clampedDay = Math.max(1, Math.min(32, Math.round(salaryCycleDay || 1)));
    const thisBsMonthStartDay = Math.min(
      clampedDay,
      getBsDaysInMonth(todayBs.year, todayBs.month)
    );

    const baseBs =
      todayBs.day < thisBsMonthStartDay
        ? addBsMonths(todayBs.year, todayBs.month, -1)
        : { year: todayBs.year, month: todayBs.month };

    const targetBs = addBsMonths(baseBs.year, baseBs.month, cycleOffset);
    const nextBs = addBsMonths(targetBs.year, targetBs.month, 1);

    startDate = bsToAd(
      targetBs.year,
      targetBs.month,
      Math.min(clampedDay, getBsDaysInMonth(targetBs.year, targetBs.month))
    );
    const nextCycleStartDate = bsToAd(
      nextBs.year,
      nextBs.month,
      Math.min(clampedDay, getBsDaysInMonth(nextBs.year, nextBs.month))
    );
    endDate = addDaysMidnight(nextCycleStartDate, -1);
  } else {
    const clampedDay = Math.max(1, Math.min(31, Math.round(salaryCycleDay || 1)));

    // Determine the base cycle start month for cycleOffset === 0
    const candidateThisMonth = getClampedDayInMonth(
      today.getFullYear(),
      today.getMonth(),
      clampedDay
    );

    const baseStartYear = today.getFullYear();
    let baseStartMonth = today.getMonth();

    if (diffDaysMidnight(candidateThisMonth, today) < 0) {
      // Today is before this month's cycle start day, so current cycle started last month
      baseStartMonth -= 1;
    }

    // Apply cycleOffset (in months)
    const targetMonthDate = new Date(
      baseStartYear,
      baseStartMonth + cycleOffset,
      1
    );
    startDate = getClampedDayInMonth(
      targetMonthDate.getFullYear(),
      targetMonthDate.getMonth(),
      clampedDay
    );

    const nextCycleMonthDate = new Date(
      targetMonthDate.getFullYear(),
      targetMonthDate.getMonth() + 1,
      1
    );
    const nextCycleStartDate = getClampedDayInMonth(
      nextCycleMonthDate.getFullYear(),
      nextCycleMonthDate.getMonth(),
      clampedDay
    );

    // Cycle ends on the day before the next cycle starts (midnight-normalized)
    endDate = addDaysMidnight(nextCycleStartDate, -1);
  }

  const totalDays = Math.max(1, diffDaysMidnight(startDate, endDate) + 1);
  const isCurrentCycle =
    diffDaysMidnight(startDate, today) >= 0 && diffDaysMidnight(today, endDate) >= 0;
  const isPastCycle = diffDaysMidnight(endDate, today) > 0;
  const isFutureCycle = diffDaysMidnight(today, startDate) > 0;

  let elapsedDays = 0;
  let remainingDays = totalDays;

  if (isCurrentCycle) {
    elapsedDays = diffDaysMidnight(startDate, today) + 1;
    remainingDays = diffDaysMidnight(today, endDate) + 1; // includes today
  } else if (isPastCycle) {
    elapsedDays = totalDays;
    remainingDays = 0;
  } else if (isFutureCycle) {
    elapsedDays = 0;
    remainingDays = totalDays;
  }

  return {
    startDate,
    endDate,
    startISO: toISODate(startDate),
    endISO: toISODate(endDate),
    totalDays,
    elapsedDays,
    remainingDays,
    cycleOffset,
    isCurrentCycle,
    isPastCycle,
    isFutureCycle,
  };
}

export function isDateInCycle(dateISO: string, cycle: SalaryCycleWindow): boolean {
  const d = toISODate(dateISO);
  return d >= cycle.startISO && d <= cycle.endISO;
}

/**
 * Bikram Sambat (BS) Calendar Data (2075 BS to 2090 BS)
 * Anchor: 2075-01-01 BS = 2018-04-14 AD
 */
const BS_MONTH_DAYS: Record<number, number[]> = {
  2075: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2076: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2077: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2078: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2079: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2084: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2085: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2086: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2087: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2088: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2089: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2090: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
};

export const BS_MONTH_NAMES_EN = [
  'Baisakh',
  'Jestha',
  'Ashadh',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
];

export const BS_MONTH_NAMES_NP = [
  'बैशाख',
  'जेठ',
  'असार',
  'श्रावण',
  'भदौ',
  'असोज',
  'कार्तिक',
  'मंसिर',
  'पुष',
  'माघ',
  'फाल्गुन',
  'चैत',
];

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

export function toDevanagariDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => DEVANAGARI_DIGITS[Number(d)] ?? d);
}

export interface BSDate {
  year: number;
  month: number; // 1 - 12
  day: number; // 1 - 32
  monthNameEn: string;
  monthNameNp: string;
}

export const BS_MIN_YEAR = 2075;
export const BS_MAX_YEAR = 2090;

export function getBsDaysInMonth(bsYear: number, bsMonth: number): number {
  const mIdx = Math.max(0, Math.min(11, Math.round(bsMonth) - 1));
  const yearTable = BS_MONTH_DAYS[bsYear];
  if (yearTable) {
    return yearTable[mIdx] ?? 30;
  }
  return 30;
}

export function addBsMonths(
  bsYear: number,
  bsMonth: number,
  offsetMonths: number
): { year: number; month: number } {
  const totalMonths = bsYear * 12 + (bsMonth - 1) + Math.round(offsetMonths);
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

export function bsToAd(bsYear: number, bsMonth: number, bsDay: number): Date {
  const safeYear = Math.round(bsYear);
  const safeMonth = Math.max(1, Math.min(12, Math.round(bsMonth)));

  if (safeYear >= BS_MIN_YEAR && safeYear <= BS_MAX_YEAR) {
    let daysOffset = 0;
    for (let y = BS_MIN_YEAR; y < safeYear; y++) {
      const yearMonths = BS_MONTH_DAYS[y];
      if (yearMonths) {
        daysOffset += yearMonths.reduce((a, b) => a + b, 0);
      }
    }
    const targetYearMonths = BS_MONTH_DAYS[safeYear];
    for (let m = 1; m < safeMonth; m++) {
      daysOffset += targetYearMonths[m - 1] ?? 30;
    }
    const maxDay = targetYearMonths[safeMonth - 1] ?? 30;
    const safeDay = Math.max(1, Math.min(maxDay, Math.round(bsDay)));
    daysOffset += safeDay - 1;
    return addDaysMidnight(BS_ANCHOR_AD, daysOffset);
  }

  // Fallback inverse approximation for dates outside 2075-2090 BS
  const approxAd = new Date(
    safeYear,
    safeMonth - 1,
    Math.max(1, Math.min(31, Math.round(bsDay))),
    0,
    0,
    0,
    0
  );
  return addDaysMidnight(approxAd, -20714);
}

const BS_ANCHOR_AD = new Date(2018, 3, 14, 0, 0, 0, 0); // 2018-04-14 AD = 2075-01-01 BS

export function adToBs(adInput?: Date | string): BSDate {
  const ad = normalizeMidnight(adInput);
  let daysDelta = diffDaysMidnight(BS_ANCHOR_AD, ad);

  if (daysDelta >= 0) {
    let bsYear = 2075;
    while (BS_MONTH_DAYS[bsYear]) {
      const months = BS_MONTH_DAYS[bsYear];
      const yearTotal = months.reduce((a, b) => a + b, 0);
      if (daysDelta < yearTotal) {
        for (let m = 0; m < 12; m++) {
          if (daysDelta < months[m]) {
            const day = daysDelta + 1;
            return {
              year: bsYear,
              month: m + 1,
              day,
              monthNameEn: BS_MONTH_NAMES_EN[m],
              monthNameNp: BS_MONTH_NAMES_NP[m],
            };
          }
          daysDelta -= months[m];
        }
      }
      daysDelta -= yearTotal;
      bsYear++;
    }
  }

  // Fallback approximation for dates outside 2075-2090 BS (~56 years 8 months 17 days offset)
  const approxShifted = addDaysMidnight(ad, 20714);
  const mIdx = approxShifted.getMonth();
  return {
    year: approxShifted.getFullYear(),
    month: mIdx + 1,
    day: approxShifted.getDate(),
    monthNameEn: BS_MONTH_NAMES_EN[mIdx],
    monthNameNp: BS_MONTH_NAMES_NP[mIdx],
  };
}

export function formatCalendarDate(
  adInput: Date | string,
  calendarMode: CalendarMode,
  options?: { includeYear?: boolean; showDevanagari?: boolean }
): string {
  const includeYear = options?.includeYear ?? true;
  const d = normalizeMidnight(adInput);

  if (calendarMode === 'BS') {
    const bs = adToBs(d);
    if (options?.showDevanagari) {
      return includeYear
        ? `${bs.day} ${bs.monthNameEn} ${bs.year} (${toDevanagariDigits(bs.day)} ${bs.monthNameNp} ${toDevanagariDigits(bs.year)})`
        : `${bs.day} ${bs.monthNameEn} (${toDevanagariDigits(bs.day)} ${bs.monthNameNp})`;
    }
    return includeYear
      ? `${bs.day} ${bs.monthNameEn} ${bs.year} BS`
      : `${bs.day} ${bs.monthNameEn}`;
  }

  // AD Formatting
  const formatter = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(includeYear ? { year: 'numeric' } : {}),
  });
  return formatter.format(d);
}

export function formatCycleRangeLabel(
  cycle: SalaryCycleWindow,
  calendarMode: CalendarMode
): string {
  if (calendarMode === 'BS') {
    const startBs = adToBs(cycle.startDate);
    const endBs = adToBs(cycle.endDate);
    const sameYear = startBs.year === endBs.year;
    if (sameYear) {
      return `${startBs.day} ${startBs.monthNameEn} – ${endBs.day} ${endBs.monthNameEn} ${endBs.year} BS`;
    }
    return `${startBs.day} ${startBs.monthNameEn} ${startBs.year} – ${endBs.day} ${endBs.monthNameEn} ${endBs.year} BS`;
  }

  const sameYear = cycle.startDate.getFullYear() === cycle.endDate.getFullYear();
  const startStr = formatCalendarDate(cycle.startDate, 'AD', { includeYear: !sameYear });
  const endStr = formatCalendarDate(cycle.endDate, 'AD', { includeYear: true });
  return `${startStr} – ${endStr}`;
}

export interface SinkingFundResult {
  daysRemaining: number;
  isOverdue: boolean;
  perDay: number;
  perMonth: number;
}

/**
 * Computes daily and monthly set-aside amounts for a future cost or sinking fund.
 */
export function calculateSinkingFund(
  estimatedAmount: number,
  targetDateISO: string,
  todayISO: string = toISODate()
): SinkingFundResult {
  const safeAmount = Math.max(0, Number.isFinite(estimatedAmount) ? estimatedAmount : 0);
  const diff = diffDaysMidnight(todayISO, targetDateISO);
  const isOverdue = diff < 0;
  const daysRemaining = Math.max(1, diff);
  const perDay = safeAmount / daysRemaining;
  const monthsRemaining = Math.max(1, daysRemaining / 30);
  const perMonth = safeAmount / monthsRemaining;

  return {
    daysRemaining: diff,
    isOverdue,
    perDay,
    perMonth,
  };
}

export interface NoSpendDayEntry {
  iso: string;
  spent: number;
  isNoSpend: boolean;
}

export interface NoSpendStats {
  currentStreak: number;
  noSpendDaysInCycle: number;
  elapsedDaysChecked: number;
  recentDays: NoSpendDayEntry[];
}

/**
 * Computes No-Spend Day streak and active cycle breakdown.
 * Counts cash expenses (excluding 'Savings & Investment') and payable credit entries as spend.
 */
export function computeNoSpendStats(
  transactions: Transaction[],
  cycleWindow: SalaryCycleWindow,
  todayISO: string = toISODate()
): NoSpendStats {
  const spendByDate = new Map<string, number>();

  for (const tx of transactions) {
    const isSpend =
      (tx.type === 'expense' && tx.category !== 'Savings & Investment') ||
      (tx.type === 'credit' && tx.creditDirection !== 'receivable');
    if (isSpend) {
      const iso = toISODate(tx.date);
      spendByDate.set(iso, (spendByDate.get(iso) || 0) + tx.amount);
    }
  }

  // Current consecutive no-spend streak walking backwards from today (up to 90 days)
  let currentStreak = 0;
  for (let i = 0; i < 90; i++) {
    const dayISO = toISODate(addDaysMidnight(todayISO, -i));
    const spent = spendByDate.get(dayISO) || 0;
    if (spent <= 0) {
      currentStreak++;
    } else {
      break;
    }
  }

  // Count no-spend days inside active cycle (up to today if current cycle)
  const checkEndISO = cycleWindow.isCurrentCycle
    ? todayISO
    : cycleWindow.isPastCycle
    ? cycleWindow.endISO
    : '';

  let noSpendDaysInCycle = 0;
  let elapsedDaysChecked = 0;

  if (checkEndISO && checkEndISO >= cycleWindow.startISO) {
    const span = diffDaysMidnight(cycleWindow.startISO, checkEndISO) + 1;
    elapsedDaysChecked = Math.max(0, span);
    for (let i = 0; i < elapsedDaysChecked; i++) {
      const iso = toISODate(addDaysMidnight(cycleWindow.startISO, i));
      if ((spendByDate.get(iso) || 0) <= 0) {
        noSpendDaysInCycle++;
      }
    }
  }

  // Last 14 days ending on todayISO for compact mini-calendar visualization
  const recentDays: NoSpendDayEntry[] = [];
  for (let offset = -13; offset <= 0; offset++) {
    const iso = toISODate(addDaysMidnight(todayISO, offset));
    const spent = spendByDate.get(iso) || 0;
    recentDays.push({
      iso,
      spent,
      isNoSpend: spent <= 0,
    });
  }

  return {
    currentStreak,
    noSpendDaysInCycle,
    elapsedDaysChecked,
    recentDays,
  };
}
