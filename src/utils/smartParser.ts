import {
  CreditDirection,
  CreditTerm,
  CurrencyCode,
  SmartBatchAction,
  SmartBatchEntry,
  SmartBatchParseResult,
  SmartParseResult,
  TransactionType,
} from '../types';
import { addDaysMidnight, diffDaysMidnight, toISODate } from './calendar';
import { convertCurrency, roundForCurrency } from './currency';

interface RawParsePayload {
  action: SmartBatchAction;
  type: TransactionType;
  rawAmount: number;
  detectedCurrency: CurrencyCode;
  category: string;
  description: string;
  date: string;
  accountId?: string;
  creditDirection?: CreditDirection;
  creditTerm?: CreditTerm;
  partyName?: string;
  dueDate?: string;
  matchedCreditId?: string;
}

export interface SmartParserContextOptions {
  deviceApiKey?: string;
  customCategories?: string[];
  savingsAccounts?: Array<{ id: string; name: string }>;
  openCredits?: Array<{
    id: string;
    partyName: string;
    direction: CreditDirection;
    remaining: number;
  }>;
}

const CATEGORY_KEYWORDS: Array<{ category: string; keywords: string[] }> = [
  {
    category: 'Transport',
    keywords: [
      'metro',
      'subway',
      '지하철',
      'bus',
      '버스',
      'taxi',
      'pathao',
      'indrive',
      'uber',
      'sajha',
      'tmoney',
      't-money',
      'train',
      'fuel',
      'petrol',
      'scooter',
      'bike',
      'flight',
      'ticket',
      'transport',
    ],
  },
  {
    category: 'Food & Dining',
    keywords: [
      'food',
      'lunch',
      'dinner',
      'breakfast',
      'coffee',
      'tea',
      'chiya',
      'चिया',
      'cafe',
      'restaurant',
      'momo',
      'chowmein',
      'thakali',
      'khaja',
      'snack',
      'pizza',
      'burger',
      'kimchi',
      'kimbap',
      '김밥',
      'bbq',
      'meal',
    ],
  },
  {
    category: 'Groceries',
    keywords: [
      'grocery',
      'groceries',
      'vegetables',
      'tarkari',
      'milk',
      'rice',
      'fruits',
      'bhatbhateni',
      'mart',
      'supermarket',
      'kirana',
      'meat',
      'eggs',
      'cu',
      'gs25',
      '7-eleven',
      'emart',
      'convenience',
      'convenience store',
    ],
  },
  {
    category: 'Rent & Utilities',
    keywords: [
      'rent',
      'kotha',
      'electricity',
      'water',
      'internet',
      'wifi',
      'utility',
      'utilities',
      'gas',
      'recharge',
      'mobile bill',
      'ntc',
      'ncell',
    ],
  },
  {
    category: 'Remittance & Family',
    keywords: [
      'remittance',
      'ime',
      'remit',
      'family',
      'home',
      'parents',
      'mother',
      'father',
      'sent home',
    ],
  },
  {
    category: 'Shopping',
    keywords: [
      'shopping',
      'clothes',
      'shoes',
      'jacket',
      'shirt',
      'daraz',
      'amazon',
      'coupang',
      'electronics',
      'gadget',
      'gift',
    ],
  },
  {
    category: 'Healthcare',
    keywords: [
      'hospital',
      'doctor',
      'medicine',
      'pharmacy',
      'clinic',
      'dental',
      'health',
      'checkup',
      'medical',
    ],
  },
  {
    category: 'Entertainment',
    keywords: [
      'movie',
      'cinema',
      'netflix',
      'spotify',
      'game',
      'concert',
      'outing',
      'party',
      'entertainment',
    ],
  },
  {
    category: 'Education',
    keywords: [
      'tuition',
      'course',
      'book',
      'books',
      'college',
      'school',
      'university',
      'exam',
      'fee',
    ],
  },
  {
    category: 'Savings & Investment',
    keywords: [
      'saving',
      'savings',
      'sip',
      'stock',
      'shares',
      'nepse',
      'deposit',
      'fd',
      'investment',
    ],
  },
  {
    category: 'Salary & Freelance',
    keywords: [
      'salary',
      'paycheck',
      'wage',
      'freelance',
      'bonus',
      'client',
      'stipend',
      'dividend',
      'income',
    ],
  },
];

function matchesKeyword(lower: string, kw: string): boolean {
  if (/^[a-z0-9-]+$/i.test(kw)) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(lower);
  }
  return lower.includes(kw);
}

function matchWalletId(
  clause: string,
  savingsAccounts: Array<{ id: string; name: string }> = []
): string | undefined {
  if (!savingsAccounts.length) return undefined;
  const lower = clause.toLowerCase();
  const sorted = [...savingsAccounts].sort(
    (a, b) => b.name.length - a.name.length
  );
  for (const acc of sorted) {
    const cleanName = acc.name.trim().toLowerCase();
    if (!cleanName) continue;
    if (lower.includes(cleanName)) {
      return acc.id;
    }
    const firstWord = cleanName.split(/\s+/)[0];
    if (firstWord && firstWord.length >= 3 && matchesKeyword(lower, firstWord)) {
      return acc.id;
    }
  }
  return undefined;
}

function matchOpenCredit(
  clause: string,
  openCredits: NonNullable<SmartParserContextOptions['openCredits']> = []
) {
  if (!openCredits.length) return undefined;
  const lower = clause.toLowerCase();
  const sorted = [...openCredits].sort(
    (a, b) => b.partyName.length - a.partyName.length
  );
  for (const cr of sorted) {
    const name = cr.partyName.trim().toLowerCase();
    if (!name) continue;
    if (lower.includes(name)) return cr;
    const firstWord = name.split(/\s+/)[0];
    if (firstWord && firstWord.length >= 3 && matchesKeyword(lower, firstWord)) {
      return cr;
    }
  }
  return undefined;
}

/**
 * Deterministic client-side natural-language parser for a single clause.
 * Extracts rawAmount and detectedCurrency WITHOUT performing any currency conversion itself,
 * so the caller can perform a single conversion when needed.
 */
export function parseSmartEntryClientFallback(
  input: string,
  activeCurrency: CurrencyCode,
  todayISO: string = toISODate(),
  context?: Pick<SmartParserContextOptions, 'savingsAccounts' | 'openCredits'>
): RawParsePayload {
  const clean = input.trim();
  const lower = clean.toLowerCase();

  // 1. Detect explicit currency in input text (NPR & KRW only)
  let detectedCurrency: CurrencyCode = activeCurrency;
  if (/(?:₩|\bkrw\b|\bwon\b|원)/i.test(clean)) {
    detectedCurrency = 'KRW';
  } else if (/(?:रु|रू|\bnpr\b|\brs\.?\b|\brupees?\b|\bpaisa\b)/i.test(clean)) {
    detectedCurrency = 'NPR';
  }

  // 2. Extract amount (ignoring numbers part of "in 7 days", "for 1 year", or "2026-11-12")
  const textWithoutDates = clean
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\bdue\s+in\s+\d+\s+(?:days?|weeks?|months?|years?)\b/gi, ' ')
    .replace(/\b(?:in|for)\s+\d+\s+(?:days?|weeks?|months?|years?)\b/gi, ' ')
    .replace(/\b\d+\s+days?\s+ago\b/gi, ' ');

  let rawAmount = 0;
  const amountRegex =
    /(?:रु|रू|rs\.?|npr|krw|₩)?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*(k|lakh|lakhs|m|만)?(?:\b|(?=[^a-zA-Z0-9]|$))/gi;
  let match: RegExpExecArray | null;

  while ((match = amountRegex.exec(textWithoutDates)) !== null) {
    const integerPart = match[1].replace(/,/g, '');
    const decimalPart = match[2] ? `.${match[2]}` : '';
    const suffix = (match[3] || '').toLowerCase();
    let num = parseFloat(`${integerPart}${decimalPart}`);
    if (!Number.isFinite(num) || num <= 0) continue;

    if (suffix === 'k') num *= 1_000;
    else if (suffix === 'lakh' || suffix === 'lakhs') num *= 100_000;
    else if (suffix === 'm') num *= 1_000_000;
    else if (suffix === '만') num *= 10_000;

    rawAmount = num;
    break;
  }

  // 3. Detect settlement / transaction type & credit direction
  let action: SmartBatchAction = 'transaction';
  let type: TransactionType = 'expense';
  let creditDirection: CreditDirection | undefined;
  let matchedCreditId: string | undefined;

  const isSettlementPhrase =
    /\b(paid\s+back|pay\s+back|repaid|repay|returned|return|settled|settle|tiryo|tire|firta|phirta)\b/i.test(
      clean
    );
  const matchedOpenCredit = isSettlementPhrase
    ? matchOpenCredit(clean, context?.openCredits || [])
    : undefined;

  const isCreditPayable =
    /\b(udharo|उधारो|borrowed|borrow|owe|owed|on credit|credit from|payable|to pay|baaki|बाँकी|bata\b.*\bliye)\b/i.test(
      clean
    );
  const isCreditReceivable =
    /\b(lent|lend|gave\s+(?:[\w.,]+\s+)?to\b|gave\s+on\s+credit|receivable|to receive|due from|owes me|सापटी दिएँ|lai\b.*\bdiye)\b/i.test(
      clean
    );
  const isIncome =
    /\b(received|salary|earned|income|got paid|bonus|freelance|refund|cashback|deposit from)\b/i.test(
      clean
    );

  if (matchedOpenCredit) {
    action = 'credit-settlement';
    type = 'credit';
    creditDirection = matchedOpenCredit.direction;
    matchedCreditId = matchedOpenCredit.id;
  } else if (isCreditReceivable) {
    type = 'credit';
    creditDirection = 'receivable';
  } else if (isCreditPayable) {
    type = 'credit';
    creditDirection = 'payable';
  } else if (isIncome) {
    type = 'income';
  } else {
    type = 'expense';
  }

  // 4. Extract party name for credit / settlement transactions
  let partyName: string | undefined = matchedOpenCredit?.partyName;
  if (type === 'credit' && !partyName) {
    const romanNepaliMatch = /\b([A-Z][a-zA-Z0-9]*)\s+(?:bata|lai)\b/i.exec(clean);
    const englishPartyMatch =
      /\b(?:from|to|with|at)\s+([A-Za-z][a-zA-Z0-9]*(?:\s+[A-Za-z][a-zA-Z0-9]*)?)/i.exec(
        clean
      );
    const rawCandidate = romanNepaliMatch?.[1] || englishPartyMatch?.[1];
    if (rawCandidate) {
      const candidate = rawCandidate
        .replace(
          /\b(on|due|yesterday|today|tomorrow|for|udharo|credit|from|by)\b.*$/i,
          ''
        )
        .trim();
      if (candidate) {
        partyName = candidate.charAt(0).toUpperCase() + candidate.slice(1);
      }
    }
    if (!partyName) {
      partyName =
        creditDirection === 'receivable'
          ? 'Friend / Contact'
          : 'Local Shop / Contact';
    }
  }

  // 5. Detect transaction date & due date
  let date = todayISO;
  if (/\byesterday\b|\bहिजो\b|\bhijo\b/i.test(clean)) {
    date = toISODate(addDaysMidnight(todayISO, -1));
  } else if (/\bday before yesterday\b|\bअस्ति\b|\basti\b/i.test(clean)) {
    date = toISODate(addDaysMidnight(todayISO, -2));
  } else {
    const agoMatch = /\b(\d+)\s+days?\s+ago\b/i.exec(clean);
    const isoMatch = /\b(\d{4}-\d{2}-\d{2})\b/.exec(clean);
    if (agoMatch) {
      date = toISODate(addDaysMidnight(todayISO, -Number(agoMatch[1])));
    } else if (isoMatch) {
      date = isoMatch[1];
    }
  }

  let dueDate: string | undefined;
  let creditTerm: CreditTerm | undefined;
  if (type === 'credit') {
    const dueInDays = /\b(?:due\s+in|in|for)\s+(\d+)\s+days?\b/i.exec(clean);
    const dueInWeeks = /\b(?:due\s+in|in|for)\s+(\d+)\s+weeks?\b/i.exec(clean);
    const dueInMonths = /\b(?:due\s+in|in|for)\s+(\d+)\s+months?\b/i.exec(clean);
    const dueInYears = /\b(?:due\s+in|in|for)\s+(\d+)\s+years?\b/i.exec(clean);
    const hasLongTermKeywords =
      /\b(long[- ]?term|loan|emi|installment|mortgage|rin|ऋण|years?)\b/i.test(
        clean
      ) ||
      Boolean(dueInYears) ||
      (dueInMonths !== null && Number(dueInMonths[1]) >= 2) ||
      (dueInDays !== null && Number(dueInDays[1]) >= 60);

    creditTerm = hasLongTermKeywords ? 'long-term' : 'short-term';

    if (action === 'transaction') {
      if (dueInDays) {
        dueDate = toISODate(addDaysMidnight(date, Number(dueInDays[1])));
      } else if (dueInWeeks) {
        dueDate = toISODate(addDaysMidnight(date, Number(dueInWeeks[1]) * 7));
      } else if (dueInMonths) {
        dueDate = toISODate(addDaysMidnight(date, Number(dueInMonths[1]) * 30));
      } else if (dueInYears) {
        dueDate = toISODate(addDaysMidnight(date, Number(dueInYears[1]) * 365));
      } else if (/\bnext week\b/i.test(clean)) {
        dueDate = toISODate(addDaysMidnight(date, 7));
      } else if (/\bnext month\b/i.test(clean)) {
        dueDate = toISODate(addDaysMidnight(date, 30));
      } else if (creditTerm === 'long-term') {
        dueDate = toISODate(addDaysMidnight(date, 180));
      } else {
        dueDate = toISODate(addDaysMidnight(date, 14));
      }
    }
  }

  // 6. Detect category
  let category =
    type === 'income'
      ? 'Salary & Freelance'
      : type === 'credit'
      ? 'Udharo / Credit'
      : 'Others';
  if (action === 'transaction') {
    for (const entry of CATEGORY_KEYWORDS) {
      if (entry.keywords.some((kw) => matchesKeyword(lower, kw))) {
        category = entry.category;
        break;
      }
    }
  }

  // 7. Match optional savings/wallet account
  const accountId =
    action === 'transaction' && type === 'credit'
      ? undefined
      : matchWalletId(clean, context?.savingsAccounts);

  // 8. Build a clean, readable description
  let description = clean
    .replace(/(?:रु|रू|\brs\.?\b|\bnpr\b|\bkrw\b|₩|\bwon\b)/gi, '')
    .replace(/\b(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*(?:k|lakh|lakhs|m|만)?\b/gi, '')
    .replace(/\b(spent|paid|bought|received|got|on|for|yesterday|today)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (action === 'credit-settlement' && partyName) {
    description = `Repayment — ${partyName}`;
  } else if (!description || description.length < 2) {
    description =
      type === 'credit'
        ? `${creditDirection === 'receivable' ? 'Lent to' : 'Borrowed from'} ${partyName}`
        : `${category} entry`;
  } else {
    description = description.charAt(0).toUpperCase() + description.slice(1);
  }

  return {
    action,
    type,
    rawAmount,
    detectedCurrency,
    category,
    description,
    date,
    accountId,
    creditDirection,
    creditTerm,
    partyName,
    dueDate,
    matchedCreditId,
  };
}

/**
 * Splits a multi-clause natural-language sentence into individual clauses
 * without breaking formatted numbers like 18,000 or 50,000.
 */
export function splitSmartSentenceClauses(input: string): string[] {
  const step1 = input
    .split(/[\r\n;]+/)
    .flatMap((chunk) =>
      chunk.split(/,\s+(?=[a-zA-Z\u0900-\u097F\uAC00-\uD7AF₹रु₩\d])/)
    )
    .map((s) => s.trim())
    .filter(Boolean);

  const clauses: string[] = [];
  for (const part of step1) {
    const andParts = part.split(/\s+\band\b\s+/i);
    if (andParts.length > 1) {
      let buffer = andParts[0];
      for (let i = 1; i < andParts.length; i++) {
        const next = andParts[i];
        if (/\d/.test(buffer) && /\d/.test(next)) {
          clauses.push(buffer.trim());
          buffer = next;
        } else {
          buffer = `${buffer} and ${next}`;
        }
      }
      if (buffer.trim()) clauses.push(buffer.trim());
    } else {
      clauses.push(part);
    }
  }

  return clauses.filter(Boolean);
}

export function parseSmartBatchClientFallback(
  input: string,
  activeCurrency: CurrencyCode,
  todayISO: string = toISODate(),
  context?: Pick<SmartParserContextOptions, 'savingsAccounts' | 'openCredits'>
): RawParsePayload[] {
  const clauses = splitSmartSentenceClauses(input);
  if (clauses.length === 0) {
    return [
      parseSmartEntryClientFallback(input, activeCurrency, todayISO, context),
    ];
  }

  const parsed = clauses.map((c) =>
    parseSmartEntryClientFallback(c, activeCurrency, todayISO, context)
  );
  // If multiple fragments came back and only one has an amount, keep meaningful rows
  const withAmount = parsed.filter((p) => p.rawAmount > 0);
  if (withAmount.length > 0) {
    return withAmount;
  }
  return [parsed[0]];
}

const BUILTIN_CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Transport',
  'Rent & Utilities',
  'Shopping',
  'Healthcare',
  'Entertainment',
  'Remittance & Family',
  'Salary & Freelance',
  'Education',
  'Savings & Investment',
  'Udharo / Credit',
  'Others',
];

function buildBatchGeminiPrompt(
  text: string,
  activeCurrency: CurrencyCode,
  todayISO: string,
  options?: SmartParserContextOptions
): string {
  const customCategories = options?.customCategories || [];
  const categoryList = Array.from(
    new Set([...BUILTIN_CATEGORIES, ...customCategories])
  );
  const accountsText =
    options?.savingsAccounts && options.savingsAccounts.length > 0
      ? options.savingsAccounts.map((a) => `${a.id}: "${a.name}"`).join(', ')
      : 'none';
  const creditsText =
    options?.openCredits && options.openCredits.length > 0
      ? options.openCredits
          .map(
            (c) =>
              `${c.id}: ${c.partyName} (${c.direction}, remaining ${c.remaining})`
          )
          .join('; ')
      : 'none';

  return `You are an intelligent financial parser for "Mero Khata", a personal finance & udharo ledger app supporting English, Nepali, Romanized Nepali, and Korean terms.
Parse the user's sentence or paragraph into ONE OR MORE structured entries inside a JSON object { "entries": [...] }.
Reference today date: ${todayISO}.
User's active currency: ${activeCurrency} (ONLY supported currencies: "NPR", "KRW").

User wallets/accounts: [${accountsText}]
User open credit/debt entries: [${creditsText}]
Allowed categories: ${categoryList.map((c) => `"${c}"`).join(' | ')}

PARSING RULES:
1. Multi-entry: Split multiple items in one sentence (e.g. "metro 1800, bus 1550, borrowed 50000 from Ramesh, gave 10000 to Suman") into separate entries in "entries".
2. NO DOUBLE CURRENCY CONVERSION:
   - "rawAmount": exact numeric number mentioned (expand "50k" -> 50000, "1만" -> 10000, "2 lakh" -> 200000). Do NOT convert currency yourself.
   - "detectedCurrency": "NPR" or "KRW" ONLY if explicitly mentioned (रु/Rs/NPR vs ₩/KRW/won/원). Otherwise set to "${activeCurrency}".
3. Debt/Credit vs Repayment:
   - Borrowed / udharo / "bata liye" -> action: "transaction", type: "credit", creditDirection: "payable", partyName: lender name, category: "Udharo / Credit".
   - Lent / gave money to person / "lai diye" -> action: "transaction", type: "credit", creditDirection: "receivable", partyName: receiver name, category: "Udharo / Credit".
   - Credit term ("creditTerm"): Set "long-term" ONLY for multi-month/yearly loans, EMIs, mortgages, or phrases mentioning "long-term" / "loan" / ">= 60 days"; otherwise set "short-term" for daily/weekly udharo.
   - Paid back / returned / repaid / settled -> if party matches an open credit above, set action: "credit-settlement", type: "credit", matchedCreditId: matching credit id, partyName: matching partyName.
4. Wallet match: If the clause mentions a wallet/account (like eSewa, Cash, Nabil, Kakao, Bank) matching one above, set "accountId" to its exact id; otherwise omit it.

Return strictly valid JSON:
{
  "entries": [
    {
      "action": "transaction" | "credit-settlement",
      "type": "expense" | "income" | "credit",
      "rawAmount": number,
      "detectedCurrency": "NPR" | "KRW",
      "category": string,
      "description": string,
      "date": "YYYY-MM-DD",
      "accountId": string | null,
      "creditDirection": "payable" | "receivable" | null,
      "creditTerm": "short-term" | "long-term" | null,
      "partyName": string | null,
      "dueDate": "YYYY-MM-DD" | null,
      "matchedCreditId": string | null
    }
  ]
}

User input: "${text}"`;
}

function normalizeParsedPayload(
  p: Record<string, unknown>,
  input: string,
  activeCurrency: CurrencyCode,
  todayISO: string,
  context?: Pick<SmartParserContextOptions, 'savingsAccounts' | 'openCredits'>
): RawParsePayload | null {
  if (!p || typeof p.rawAmount !== 'number' || !Number.isFinite(p.rawAmount)) {
    return null;
  }
  const validCurrency: CurrencyCode =
    p.detectedCurrency === 'KRW' || p.detectedCurrency === 'NPR'
      ? p.detectedCurrency
      : activeCurrency;

  const validAction: SmartBatchAction =
    p.action === 'credit-settlement' ? 'credit-settlement' : 'transaction';

  const type: TransactionType =
    validAction === 'credit-settlement'
      ? 'credit'
      : p.type === 'income' || p.type === 'credit' || p.type === 'expense'
      ? p.type
      : 'expense';

  const validAccountId =
    typeof p.accountId === 'string' &&
    context?.savingsAccounts?.some((a) => a.id === p.accountId)
      ? p.accountId
      : undefined;

  const matchedCredit =
    validAction === 'credit-settlement' && typeof p.matchedCreditId === 'string'
      ? context?.openCredits?.find((c) => c.id === p.matchedCreditId)
      : undefined;

  const parsedDate =
    typeof p.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.date)
      ? p.date
      : todayISO;
  const parsedDueDate =
    typeof p.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.dueDate)
      ? p.dueDate
      : undefined;

  let creditTerm: CreditTerm | undefined;
  if (type === 'credit') {
    if (p.creditTerm === 'long-term' || p.creditTerm === 'short-term') {
      creditTerm = p.creditTerm;
    } else if (parsedDueDate && diffDaysMidnight(parsedDate, parsedDueDate) >= 60) {
      creditTerm = 'long-term';
    } else {
      creditTerm = 'short-term';
    }
  }

  return {
    action: matchedCredit ? 'credit-settlement' : 'transaction',
    type,
    rawAmount: Number(p.rawAmount) || 0,
    detectedCurrency: validCurrency,
    category:
      typeof p.category === 'string' && p.category.trim()
        ? p.category.trim()
        : type === 'credit'
        ? 'Udharo / Credit'
        : 'Others',
    description:
      typeof p.description === 'string' && p.description.trim()
        ? p.description.trim()
        : input.trim(),
    date: parsedDate,
    accountId: validAccountId,
    creditDirection:
      matchedCredit?.direction ||
      (p.creditDirection === 'receivable' ? 'receivable' : 'payable'),
    creditTerm,
    partyName:
      matchedCredit?.partyName ||
      (typeof p.partyName === 'string' && p.partyName.trim()
        ? p.partyName.trim()
        : undefined),
    dueDate: parsedDueDate,
    matchedCreditId: matchedCredit?.id,
  };
}

function finalizeBatchEntry(
  raw: RawParsePayload,
  index: number,
  activeCurrency: CurrencyCode,
  ratesToNPR: Record<CurrencyCode, number>
): SmartBatchEntry {
  const wasConverted = raw.detectedCurrency !== activeCurrency;
  const convertedAmount = wasConverted
    ? convertCurrency(
        raw.rawAmount,
        raw.detectedCurrency,
        activeCurrency,
        ratesToNPR
      )
    : roundForCurrency(raw.rawAmount, activeCurrency);

  const creditTerm: CreditTerm | undefined =
    raw.type === 'credit' ? raw.creditTerm || 'short-term' : undefined;

  const defaultDueDays = creditTerm === 'long-term' ? 180 : 14;

  return {
    id: `sb-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    action: raw.action,
    type: raw.type,
    rawAmount: raw.rawAmount,
    detectedCurrency: raw.detectedCurrency,
    convertedAmount,
    wasConverted,
    category: raw.category,
    description: raw.description,
    date: raw.date,
    accountId: raw.accountId,
    creditDirection:
      raw.type === 'credit' ? raw.creditDirection || 'payable' : undefined,
    creditTerm,
    partyName: raw.type === 'credit' ? raw.partyName : undefined,
    dueDate:
      raw.type === 'credit' && raw.action === 'transaction'
        ? raw.dueDate || toISODate(addDaysMidnight(raw.date, defaultDueDays))
        : undefined,
    matchedCreditId: raw.matchedCreditId,
    selected: true,
  };
}

/**
 * Tests connectivity and validity of a device-stored Gemini API key.
 */
export async function testGeminiApiKey(
  apiKey: string
): Promise<{ ok: boolean; message: string }> {
  const key = apiKey.trim();
  if (!key) {
    return { ok: false, message: 'Please enter an API key first.' };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }],
          generationConfig: { maxOutputTokens: 8, temperature: 0 },
        }),
        signal: controller.signal,
      }
    );
    clearTimeout(timer);

    if (response.ok) {
      return {
        ok: true,
        message: 'Connected! Gemini 2.5 Flash is ready on this device.',
      };
    }
    const errBody = await response.json().catch(() => null);
    const detail = errBody?.error?.message || `HTTP ${response.status}`;
    return { ok: false, message: `Gemini rejected the key: ${detail}` };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Connection failed: ${err.message}`
          : 'Network error testing Gemini API.',
    };
  }
}

/**
 * Multi-entry natural-language parser:
 * 1) Device-stored Gemini API key (works directly on GitHub Pages / mobile PWA)
 * 2) Optional local Express `./api/gemini/parse` backend
 * 3) Upgraded multi-clause client-side fallback when offline or unconfigured.
 * Guarantees currency is converted AT MOST ONCE per entry.
 */
export async function parseSmartBatch(
  input: string,
  activeCurrency: CurrencyCode,
  ratesToNPR: Record<CurrencyCode, number>,
  todayISO: string = toISODate(),
  options?: SmartParserContextOptions
): Promise<SmartBatchParseResult> {
  let rawEntries: RawParsePayload[] | null = null;
  let source: 'gemini-api' | 'client-fallback' = 'client-fallback';
  const deviceKey = (options?.deviceApiKey || '').trim();

  // Priority 1: Direct browser Gemini API
  if (deviceKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);

      const response = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': deviceKey,
          },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: buildBatchGeminiPrompt(
                      input,
                      activeCurrency,
                      todayISO,
                      options
                    ),
                  },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.1,
            },
          }),
          signal: controller.signal,
        }
      );

      clearTimeout(timer);

      if (response.ok) {
        const data = await response.json();
        const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof rawJson === 'string') {
          const parsedObj = JSON.parse(rawJson) as Record<string, unknown>;
          const list = Array.isArray(parsedObj?.entries)
            ? parsedObj.entries
            : [parsedObj];
          const normalizedList = list
            .map((item) =>
              normalizeParsedPayload(
                item as Record<string, unknown>,
                input,
                activeCurrency,
                todayISO,
                options
              )
            )
            .filter(
              (x: RawParsePayload | null): x is RawParsePayload =>
                x !== null && x.rawAmount > 0
            );
          if (normalizedList.length > 0) {
            rawEntries = normalizedList;
            source = 'gemini-api';
          }
        }
      }
    } catch {
      // Fall through to backend / client fallback
    }
  }

  // Priority 2: Optional local Express + Gemini backend
  if (!rawEntries) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2800);

      const response = await fetch('./api/gemini/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: input,
          activeCurrency,
          todayISO,
          customCategories: options?.customCategories || [],
          savingsAccounts: options?.savingsAccounts || [],
          openCredits: options?.openCredits || [],
          batch: true,
        }),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (response.ok) {
        const data = await response.json();
        const rawList = Array.isArray(data?.entries)
          ? data.entries
          : data?.parsed && typeof data.parsed === 'object'
          ? [data.parsed]
          : null;
        if (rawList) {
          const normalizedList = rawList
            .map((item: unknown) =>
              normalizeParsedPayload(
                item as Record<string, unknown>,
                input,
                activeCurrency,
                todayISO,
                options
              )
            )
            .filter(
              (x: RawParsePayload | null): x is RawParsePayload =>
                x !== null && x.rawAmount > 0
            );
          if (normalizedList.length > 0) {
            rawEntries = normalizedList;
            source = 'gemini-api';
          }
        }
      }
    } catch {
      // Expected on static hosting (GitHub Pages) or when Express backend is not running
    }
  }

  // Priority 3: Offline multi-clause deterministic client-side parser
  if (!rawEntries) {
    rawEntries = parseSmartBatchClientFallback(
      input,
      activeCurrency,
      todayISO,
      options
    );
    source = 'client-fallback';
  }

  return {
    entries: rawEntries.map((raw, idx) =>
      finalizeBatchEntry(raw, idx, activeCurrency, ratesToNPR)
    ),
    source,
  };
}

/**
 * Single-entry convenience wrapper over parseSmartBatch.
 */
export async function parseSmartEntry(
  input: string,
  activeCurrency: CurrencyCode,
  ratesToNPR: Record<CurrencyCode, number>,
  todayISO: string = toISODate(),
  options?: SmartParserContextOptions
): Promise<SmartParseResult> {
  const batch = await parseSmartBatch(
    input,
    activeCurrency,
    ratesToNPR,
    todayISO,
    options
  );
  const first = batch.entries[0];
  return {
    type: first.type,
    rawAmount: first.rawAmount,
    detectedCurrency: first.detectedCurrency,
    convertedAmount: first.convertedAmount,
    wasConverted: first.wasConverted,
    category: first.category,
    description: first.description,
    date: first.date,
    accountId: first.accountId,
    creditDirection: first.creditDirection,
    partyName: first.partyName,
    dueDate: first.dueDate,
    source: batch.source,
  };
}
