import type {
  CurrencyUnit,
  FilingForm,
  ParseResult,
  SkippedRecord,
  ValidFiling,
} from './types';

const VALID_FORMS = new Set<FilingForm>([
  'Incorporation',
  'Accounts',
  'Annual return',
  'Share allotment',
  'Loan registered',
  'Loan repaid',
  'Director left',
  'Director joined',
]);

const VALID_UNITS = new Set<CurrencyUnit>(['rupees', 'lakhs', 'crores']);

/**
 * Normalises a date string in YYYY-MM-DD or DD/MM/YYYY format to ISO YYYY-MM-DD.
 * Returns null if the date is invalid (e.g. Feb 30, month 13, bad format).
 */
export function normaliseDate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();

  let year: number;
  let month: number;
  let day: number;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const dmyMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);

  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else if (dmyMatch) {
    day = Number(dmyMatch[1]);
    month = Number(dmyMatch[2]);
    year = Number(dmyMatch[3]);
  } else {
    return null;
  }

  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return null;
  }

  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Validates a financial year string like "2016-17".
 */
export function isValidFinancialYear(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const match = /^(\d{4})-(\d{2})$/.exec(raw.trim());
  if (!match) return false;
  const startYear = Number(match[1]);
  const endShort = Number(match[2]);
  return (startYear + 1) % 100 === endShort;
}

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function isFiniteNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function validateRecord(
  record: unknown,
  index: number,
): { ok: true; filing: ValidFiling } | { ok: false; skipped: SkippedRecord } {
  if (typeof record !== 'object' || record === null || Array.isArray(record)) {
    return {
      ok: false,
      skipped: { index, reason: 'Record is not a JSON object.' },
    };
  }

  const rec = record as Record<string, unknown>;
  const id = isNonEmptyString(rec.id) ? rec.id.trim() : undefined;

  if (!id) {
    return {
      ok: false,
      skipped: { index, reason: 'Missing or invalid filing "id".' },
    };
  }

  if (!isNonEmptyString(rec.form) || !VALID_FORMS.has(rec.form as FilingForm)) {
    return {
      ok: false,
      skipped: {
        index,
        id,
        reason: `Unknown or missing form "${String(rec.form ?? '')}".`,
      },
    };
  }

  const form = rec.form as FilingForm;
  const filed = normaliseDate(rec.filed);
  if (!filed) {
    return {
      ok: false,
      skipped: {
        index,
        id,
        reason: `Invalid or missing "filed" date "${String(rec.filed ?? '')}".`,
      },
    };
  }

  const fyRaw = rec.financial_year;
  const financial_year = fyRaw === null || fyRaw === undefined ? null : String(fyRaw).trim();

  switch (form) {
    case 'Incorporation': {
      if (!Array.isArray(rec.directors) || !rec.directors.every(isNonEmptyString)) {
        return {
          ok: false,
          skipped: { index, id, reason: 'Incorporation missing valid "directors" list.' },
        };
      }
      if (!isFiniteNumber(rec.capital_inr) || rec.capital_inr < 0) {
        return {
          ok: false,
          skipped: { index, id, reason: 'Incorporation missing valid "capital_inr".' },
        };
      }
      return {
        ok: true,
        filing: {
          id,
          form,
          filed,
          financial_year,
          directors: rec.directors.map((d) => d.trim()),
          capital_inr: rec.capital_inr,
        },
      };
    }

    case 'Accounts': {
      if (!isValidFinancialYear(financial_year)) {
        return {
          ok: false,
          skipped: {
            index,
            id,
            reason: `Accounts missing valid "financial_year" (expected YYYY-YY, got "${String(fyRaw ?? '')}").`,
          },
        };
      }
      if (!isNonEmptyString(rec.unit) || !VALID_UNITS.has(rec.unit as CurrencyUnit)) {
        return {
          ok: false,
          skipped: {
            index,
            id,
            reason: `Accounts has unknown unit "${String(rec.unit ?? '')}". Expected rupees, lakhs, or crores.`,
          },
        };
      }
      if (!isFiniteNumber(rec.revenue) || rec.revenue < 0) {
        return {
          ok: false,
          skipped: { index, id, reason: 'Accounts missing valid non-negative "revenue".' },
        };
      }
      if (!isFiniteNumber(rec.profit)) {
        return {
          ok: false,
          skipped: { index, id, reason: 'Accounts missing valid numeric "profit".' },
        };
      }
      const note = isNonEmptyString(rec.note) ? rec.note.trim() : undefined;
      return {
        ok: true,
        filing: {
          id,
          form,
          filed,
          financial_year,
          unit: rec.unit as CurrencyUnit,
          revenue: rec.revenue,
          profit: rec.profit,
          ...(note !== undefined ? { note } : {}),
        },
      };
    }

    case 'Annual return': {
      if (!isValidFinancialYear(financial_year)) {
        return {
          ok: false,
          skipped: {
            index,
            id,
            reason: `Annual return missing valid "financial_year" (got "${String(fyRaw ?? '')}").`,
          },
        };
      }
      if (!isFiniteNumber(rec.shareholders) || rec.shareholders < 0) {
        return {
          ok: false,
          skipped: { index, id, reason: 'Annual return missing valid "shareholders" count.' },
        };
      }
      return {
        ok: true,
        filing: {
          id,
          form,
          filed,
          financial_year,
          shareholders: Math.round(rec.shareholders),
        },
      };
    }

    case 'Share allotment': {
      if (!isFiniteNumber(rec.shares) || rec.shares <= 0) {
        return {
          ok: false,
          skipped: { index, id, reason: 'Share allotment missing valid positive "shares".' },
        };
      }
      if (!isFiniteNumber(rec.raised_inr) || rec.raised_inr < 0) {
        return {
          ok: false,
          skipped: { index, id, reason: 'Share allotment missing valid "raised_inr".' },
        };
      }
      return {
        ok: true,
        filing: {
          id,
          form,
          filed,
          financial_year,
          shares: Math.round(rec.shares),
          raised_inr: rec.raised_inr,
        },
      };
    }

    case 'Loan registered':
    case 'Loan repaid': {
      if (!isNonEmptyString(rec.lender)) {
        return {
          ok: false,
          skipped: { index, id, reason: `${form} missing valid "lender".` },
        };
      }
      if (!isFiniteNumber(rec.amount_inr) || rec.amount_inr <= 0) {
        return {
          ok: false,
          skipped: { index, id, reason: `${form} missing valid positive "amount_inr".` },
        };
      }
      return {
        ok: true,
        filing: {
          id,
          form,
          filed,
          financial_year,
          lender: rec.lender.trim(),
          amount_inr: rec.amount_inr,
        },
      };
    }

    case 'Director left':
    case 'Director joined': {
      if (!isNonEmptyString(rec.name)) {
        return {
          ok: false,
          skipped: { index, id, reason: `${form} missing valid director "name".` },
        };
      }
      return {
        ok: true,
        filing: {
          id,
          form,
          filed,
          financial_year,
          name: rec.name.trim(),
        },
      };
    }
  }
}

/**
 * Parses a raw JSON string into validated filings.
 */
export function parseFilingsJson(rawText: string): ParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      errorTitle: 'Empty input',
      errorMessage: 'The file or pasted text is empty.',
      howToFix: 'Paste a valid filings JSON object or upload a .json file with "company" and "filings".',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Syntax error';
    return {
      ok: false,
      errorTitle: 'Invalid JSON',
      errorMessage: `Could not parse JSON: ${detail}.`,
      howToFix: 'Check for missing commas, quotes, or brackets, then try again.',
    };
  }

  return validateFilingsData(parsed);
}

/**
 * Validates an already-parsed unknown value against the filings schema.
 */
export function validateFilingsData(input: unknown): ParseResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return {
      ok: false,
      errorTitle: 'Wrong structure',
      errorMessage: 'Expected a JSON object with "company" and "filings" fields.',
      howToFix: 'Wrap your filings array in { "company": "Company Name", "filings": [...] }.',
    };
  }

  const obj = input as Record<string, unknown>;
  if (!isNonEmptyString(obj.company)) {
    return {
      ok: false,
      errorTitle: 'Missing company name',
      errorMessage: 'The "company" field is missing or empty.',
      howToFix: 'Add a non-empty "company" string at the top level of the JSON.',
    };
  }

  if (!Array.isArray(obj.filings)) {
    return {
      ok: false,
      errorTitle: 'Missing filings list',
      errorMessage: 'The "filings" field must be an array of filing objects.',
      howToFix: 'Ensure "filings" is a JSON array: "filings": [ ... ].',
    };
  }

  if (obj.filings.length === 0) {
    return {
      ok: false,
      errorTitle: 'No filings found',
      errorMessage: 'The "filings" array is empty, so there is nothing to summarise.',
      howToFix: 'Include at least one filing record in the "filings" array.',
    };
  }

  const filings: ValidFiling[] = [];
  const skippedRecords: SkippedRecord[] = [];

  for (let i = 0; i < obj.filings.length; i++) {
    const res = validateRecord(obj.filings[i], i);
    if (res.ok) {
      filings.push(res.filing);
    } else {
      skippedRecords.push(res.skipped);
    }
  }

  if (filings.length === 0) {
    return {
      ok: false,
      errorTitle: 'No valid filings',
      errorMessage: `All ${skippedRecords.length} filing record(s) had validation errors.`,
      howToFix: 'Check that each filing has a valid "id", "form", "filed" date (YYYY-MM-DD), and form-specific fields.',
    };
  }

  return {
    ok: true,
    company: obj.company.trim(),
    filings,
    skippedRecords,
  };
}
