import { formatDate, formatInr, fyStartYear, startYearToFy, dateToFinancialYear } from './format';
import type { NormalisedData } from './normalise';
import type { DataIssue, LoanFiling, NormalisedAccounts } from './types';

export interface DetectionResult {
  accountsByFy: Map<string, NormalisedAccounts>;
  issues: DataIssue[];
  partYearFy: string | null;
}

export function detectIssues(data: NormalisedData): DetectionResult {
  const issues: DataIssue[] = [];
  // Clone accounts map so we don't mutate input
  const accountsByFy = new Map<string, NormalisedAccounts>();
  for (const [fy, acc] of data.accountsByFy.entries()) {
    accountsByFy.set(fy, { ...acc });
  }

  // 1. Duplicate filing IDs
  for (const dup of data.duplicateIds) {
    issues.push({
      id: `duplicate-${dup.id}`,
      severity: 'info',
      title: `Duplicate filing ${dup.id} removed`,
      whatWeFound: `Filing ${dup.id} appeared ${dup.count} times in the file with different date formats.`,
      whatWeDid: 'Normalised all dates to YYYY-MM-DD and kept a single copy.',
      whyItMatters: 'Prevents double-counting the same financial figures or events.',
      affectedYear: dup.financialYear,
      sourceFilingIds: [dup.id],
    });
  }

  // 2. Revised accounts
  const sortedFys = Array.from(accountsByFy.keys()).sort(
    (a, b) => fyStartYear(a) - fyStartYear(b),
  );

  for (const fy of sortedFys) {
    const acc = accountsByFy.get(fy)!;
    if (acc.isRevised && acc.originalFiling) {
      const orig = acc.originalFiling;
      issues.push({
        id: `revised-${fy}`,
        severity: 'info',
        title: `FY${fy} accounts were revised`,
        whatWeFound: `Two accounts filings exist for FY${fy}: original (${orig.id}, filed ${formatDate(orig.filedDate)}) reported revenue ${formatInr(orig.revenueInr)} and profit ${formatInr(orig.profitInr)}; revised (${acc.filingId}, filed ${formatDate(acc.filedDate)}) reported revenue ${formatInr(acc.revenueInr)} and profit ${formatInr(acc.profitInr)}.`,
        whatWeDid: 'Used the revised figures and recorded the original values for comparison.',
        whyItMatters: 'Ensures performance charts and summaries reflect the final restated numbers.',
        affectedYear: fy,
        sourceFilingIds: [orig.id, acc.filingId],
      });
    }
  }

  // 3. Suspected unit error (general rule comparing against neighbouring years)
  for (let i = 1; i < sortedFys.length - 1; i++) {
    const prevFy = sortedFys[i - 1]!;
    const currFy = sortedFys[i]!;
    const nextFy = sortedFys[i + 1]!;

    const prev = accountsByFy.get(prevFy)!;
    const curr = accountsByFy.get(currFy)!;
    const next = accountsByFy.get(nextFy)!;

    if (
      curr.reportedUnit === 'lakhs' &&
      prev.revenueInr > 0 &&
      next.revenueInr > 0 &&
      curr.revenueInr < Math.min(prev.revenueInr, next.revenueInr) * 0.1
    ) {
      const scaledRevenue = curr.revenueInr * 100;
      if (
        scaledRevenue >= prev.revenueInr * 0.3 &&
        scaledRevenue <= next.revenueInr * 3.0
      ) {
        const reportedRevText = `${curr.reportedRevenue} ${curr.reportedUnit}`;
        const reportedProfText = `${curr.reportedProfit} ${curr.reportedUnit}`;
        curr.revenueInr = scaledRevenue;
        curr.profitInr = curr.profitInr * 100;
        curr.isSuspectedUnitError = true;
        curr.correctedFromUnit = curr.reportedUnit;

        issues.push({
          id: `unit-error-${currFy}`,
          severity: 'warning',
          title: `FY${currFy} suspected unit error (lakhs vs crores)`,
          whatWeFound: `FY${currFy} reported revenue of ${reportedRevText} and profit of ${reportedProfText}, which is over 10× smaller than FY${prevFy} (${formatInr(prev.revenueInr)}) and FY${nextFy} (${formatInr(next.revenueInr)}).`,
          whatWeDid: `Interpreted the figures as crores (${formatInr(curr.revenueInr)} revenue, ${formatInr(curr.profitInr)} profit) and marked them as a suspected unit error.`,
          whyItMatters: 'Without this correction, the chart would show a sudden 99% collapse in revenue that likely reflects a unit typo rather than business reality.',
          affectedYear: currFy,
          sourceFilingIds: [curr.filingId],
        });
      }
    }
  }

  // 4. Missing accounts years (gaps)
  if (sortedFys.length >= 2) {
    const minStart = fyStartYear(sortedFys[0]!);
    const maxStart = fyStartYear(sortedFys[sortedFys.length - 1]!);
    for (let y = minStart; y <= maxStart; y++) {
      const fy = startYearToFy(y);
      if (!accountsByFy.has(fy)) {
        issues.push({
          id: `missing-accounts-${fy}`,
          severity: 'warning',
          title: `No accounts for FY${fy}`,
          whatWeFound: `No accounts filing was found for FY${fy} between FY${startYearToFy(y - 1)} and FY${startYearToFy(y + 1)}.`,
          whatWeDid: 'Left a visible gap in the chart and table instead of interpolating.',
          whyItMatters: 'Joining the line across a missing year would hide an unexplained gap in financial reporting.',
          affectedYear: fy,
          sourceFilingIds: [],
        });
      }
    }
  }

  // 5. Loan repaid before registered
  const loansRegistered = data.filings.filter(
    (f): f is LoanFiling => f.form === 'Loan registered',
  );
  const loansRepaid = data.filings.filter(
    (f): f is LoanFiling => f.form === 'Loan repaid',
  );

  for (const repaid of loansRepaid) {
    const match = loansRegistered.find(
      (reg) => reg.lender === repaid.lender && reg.amount_inr === repaid.amount_inr,
    );
    if (match && repaid.filed < match.filed) {
      const repaidFy = dateToFinancialYear(repaid.filed);
      issues.push({
        id: `loan-order-${repaid.id}-${match.id}`,
        severity: 'warning',
        title: `Loan status needs checking (${repaid.lender})`,
        whatWeFound: `A loan repayment of ${formatInr(repaid.amount_inr)} to ${repaid.lender} is dated ${formatDate(repaid.filed)}, which is before the loan registration dated ${formatDate(match.filed)}.`,
        whatWeDid: 'Kept both dates as filed without silently reordering or fixing them.',
        whyItMatters: 'A repayment dated before registration may indicate a data-entry error, a prior unrecorded facility, or an open charge that needs verification.',
        affectedYear: repaidFy,
        sourceFilingIds: [repaid.id, match.id],
      });
    }
  }

  // 6. Absent annual returns
  if (sortedFys.length > 0) {
    const minStart = fyStartYear(sortedFys[0]!);
    const maxStart = fyStartYear(sortedFys[sortedFys.length - 1]!);
    const missingReturnFys: string[] = [];
    for (let y = minStart; y <= maxStart; y++) {
      const fy = startYearToFy(y);
      if (!data.annualReturnsByFy.has(fy)) {
        missingReturnFys.push(`FY${fy}`);
      }
    }
    if (missingReturnFys.length > 0) {
      issues.push({
        id: 'absent-annual-returns',
        severity: 'info',
        title: 'Annual returns not in this file for several years',
        whatWeFound: `Annual returns are not in this file for ${missingReturnFys.join(', ')}.`,
        whatWeDid: 'Marked those years as "not in this file" rather than assuming they were not filed.',
        whyItMatters: 'Shareholder counts are only available for years where an annual return is present in this dataset.',
        affectedYear: null,
        sourceFilingIds: [],
      });
    }
  }

  // 7. Latest / current FY accounts not in file (without calling it a default)
  if (data.filings.length > 0 && sortedFys.length > 0) {
    const latestFiling = data.filings[data.filings.length - 1]!;
    const latestFilingFy = dateToFinancialYear(latestFiling.filed);
    const latestAccountsFy = sortedFys[sortedFys.length - 1]!;
    if (fyStartYear(latestFilingFy) > fyStartYear(latestAccountsFy)) {
      issues.push({
        id: `pending-accounts-${latestFilingFy}`,
        severity: 'info',
        title: `FY${latestFilingFy} accounts not in this file`,
        whatWeFound: `The latest accounts in this file are for FY${latestAccountsFy}; FY${latestFilingFy} accounts are not in this file.`,
        whatWeDid: 'Noted their absence without treating it as a filing default.',
        whyItMatters: 'Depending on the current date and statutory due dates, FY' + latestFilingFy + ' accounts may simply not be due or uploaded yet.',
        affectedYear: latestFilingFy,
        sourceFilingIds: [],
      });
    }
  }

  // 8. Part-year incorporation
  let partYearFy: string | null = null;
  const inc = data.filings.find((f) => f.form === 'Incorporation');
  if (inc) {
    const incFy = dateToFinancialYear(inc.filed);
    const incStartYear = fyStartYear(incFy);
    const apr15 = `${incStartYear}-04-15`;
    if (inc.filed > apr15 && accountsByFy.has(incFy)) {
      partYearFy = incFy;
      issues.push({
        id: `part-year-${incFy}`,
        severity: 'info',
        title: `FY${incFy} is a part year`,
        whatWeFound: `The company was incorporated on ${formatDate(inc.filed)}, so FY${incFy} covers less than a full 12-month year.`,
        whatWeDid: 'Flagged FY' + incFy + ' as a part year in the chart and table.',
        whyItMatters: 'Year-on-year growth from a part year is not a like-for-like comparison.',
        affectedYear: incFy,
        sourceFilingIds: [inc.id],
      });
    }
  }

  return {
    accountsByFy,
    issues,
    partYearFy,
  };
}
