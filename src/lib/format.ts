/**
 * Formats an amount in Indian Rupees (INR) into ₹ lakh or ₹ crore.
 * Uses Indian numbering conventions:
 * - >= 1 crore (1,00,00,000): ₹X.XX crore
 * - >= 1 lakh (1,00,000): ₹X.XX lakh
 * - < 1 lakh: ₹X,XXX (en-IN locale)
 */
export function formatInr(amountInr: number): string {
  const abs = Math.abs(amountInr);
  const sign = amountInr < 0 ? '-' : '';

  if (abs >= 10_000_000) {
    const crores = abs / 10_000_000;
    const formatted = crores.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${sign}₹${formatted} crore`;
  }

  if (abs >= 100_000) {
    const lakhs = abs / 100_000;
    const formatted = lakhs.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${sign}₹${formatted} lakh`;
  }

  const formatted = abs.toLocaleString('en-IN', {
    maximumFractionDigits: 0,
  });
  return `${sign}₹${formatted}`;
}

/**
 * Formats an ISO date string (YYYY-MM-DD) into a readable date like "11 Jul 2016".
 */
export function formatDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const monthName = months[month - 1];
  if (!monthName) return isoDate;
  return `${day} ${monthName} ${year}`;
}

/**
 * Returns the Indian Financial Year (April to March) for an ISO date (YYYY-MM-DD).
 * e.g. "2019-02-15" -> "2018-19", "2016-07-11" -> "2016-17".
 */
export function dateToFinancialYear(isoDate: string): string {
  const [yStr, mStr] = isoDate.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const startYear = month >= 4 ? year : year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endYearShort}`;
}

/**
 * Parses a financial year string like "2016-17" into its starting calendar year (2016).
 */
export function fyStartYear(fy: string): number {
  const parts = fy.split('-');
  return Number(parts[0]);
}

/**
 * Formats a starting calendar year (e.g. 2016) into "2016-17".
 */
export function startYearToFy(startYear: number): string {
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endYearShort}`;
}
