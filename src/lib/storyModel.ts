import {
  dateToFinancialYear,
  formatDate,
  formatInr,
  fyStartYear,
  startYearToFy,
} from './format';
import type { DetectionResult } from './detectIssues';
import type { NormalisedData } from './normalise';
import type {
  CompanyStory,
  FinancialYearRow,
  KeyFigures,
  SkippedRecord,
  TimelineEvent,
  TimelineYearGroup,
  ValidFiling,
} from './types';

function computeDirectors(filings: ValidFiling[]): { names: string[]; asOf: string } {
  const directors = new Set<string>();
  let asOf = filings[0]?.filed ?? '';

  for (const f of filings) {
    if (f.form === 'Incorporation') {
      for (const d of f.directors) directors.add(d);
      asOf = f.filed;
    } else if (f.form === 'Director joined') {
      directors.add(f.name);
      asOf = f.filed;
    } else if (f.form === 'Director left') {
      directors.delete(f.name);
      asOf = f.filed;
    }
  }

  return { names: Array.from(directors), asOf };
}

function describeFiling(f: ValidFiling): { title: string; detail: string } {
  switch (f.form) {
    case 'Incorporation':
      return {
        title: 'Company incorporated',
        detail: `Directors: ${f.directors.join(', ')} · Authorised/paid-up capital: ${formatInr(f.capital_inr)}`,
      };
    case 'Accounts':
      return {
        title: `Accounts filed for FY${f.financial_year}${f.note ? ` (${f.note})` : ''}`,
        detail: `Reported revenue ${f.revenue} ${f.unit}, profit ${f.profit} ${f.unit}`,
      };
    case 'Annual return':
      return {
        title: `Annual return filed for FY${f.financial_year}`,
        detail: `${f.shareholders} shareholder${f.shareholders === 1 ? '' : 's'}`,
      };
    case 'Share allotment':
      return {
        title: 'Share allotment',
        detail: `${f.shares.toLocaleString('en-IN')} shares allotted for ${formatInr(f.raised_inr)}`,
      };
    case 'Loan registered':
      return {
        title: 'Loan registered',
        detail: `${formatInr(f.amount_inr)} from ${f.lender}`,
      };
    case 'Loan repaid':
      return {
        title: 'Loan repaid',
        detail: `${formatInr(f.amount_inr)} to ${f.lender}`,
      };
    case 'Director joined':
      return {
        title: 'Director joined',
        detail: f.name,
      };
    case 'Director left':
      return {
        title: 'Director left',
        detail: f.name,
      };
  }
}

export function buildStoryModel(
  data: NormalisedData,
  detection: DetectionResult,
  skippedRecords: SkippedRecord[] = [],
): CompanyStory {
  const { accountsByFy, issues, partYearFy } = detection;

  const sortedAccountFys = Array.from(accountsByFy.keys()).sort(
    (a, b) => fyStartYear(a) - fyStartYear(b),
  );

  // Build financialYears table including gaps
  const financialYears: FinancialYearRow[] = [];
  if (sortedAccountFys.length > 0) {
    const minStart = fyStartYear(sortedAccountFys[0]!);
    const maxStart = fyStartYear(sortedAccountFys[sortedAccountFys.length - 1]!);
    for (let y = minStart; y <= maxStart; y++) {
      const fy = startYearToFy(y);
      const accounts = accountsByFy.get(fy) ?? null;
      const ar = data.annualReturnsByFy.get(fy);
      financialYears.push({
        financialYear: fy,
        accounts,
        isPartYear: fy === partYearFy,
        hasAnnualReturn: Boolean(ar),
        shareholders: ar ? ar.shareholders : null,
      });
    }
  }

  // Key figures
  const latestAccFy = sortedAccountFys[sortedAccountFys.length - 1];
  const latestAcc = latestAccFy ? accountsByFy.get(latestAccFy) : undefined;

  const sortedArFys = Array.from(data.annualReturnsByFy.keys()).sort(
    (a, b) => fyStartYear(a) - fyStartYear(b),
  );
  const latestArFy = sortedArFys[sortedArFys.length - 1];
  const latestAr = latestArFy ? data.annualReturnsByFy.get(latestArFy) : undefined;

  const keyFigures: KeyFigures = {
    latestRevenue: latestAcc
      ? {
          amountInr: latestAcc.revenueInr,
          financialYear: latestAcc.financialYear,
          isSuspectedUnitError: latestAcc.isSuspectedUnitError,
        }
      : null,
    latestProfit: latestAcc
      ? {
          amountInr: latestAcc.profitInr,
          financialYear: latestAcc.financialYear,
          isLoss: latestAcc.profitInr < 0,
        }
      : null,
    directors: computeDirectors(data.filings),
    shareholders: latestAr
      ? {
          count: latestAr.shareholders,
          financialYear: latestAr.financial_year,
        }
      : null,
  };

  // Timeline grouped by Financial Year (April to March)
  const timelineMap = new Map<string, TimelineEvent[]>();
  for (const f of data.filings) {
    const fy = f.financial_year ?? dateToFinancialYear(f.filed);
    const { title, detail } = describeFiling(f);
    const list = timelineMap.get(fy) ?? [];
    list.push({
      id: f.id,
      form: f.form,
      filedDate: f.filed,
      financialYear: fy,
      title,
      detail,
    });
    timelineMap.set(fy, list);
  }

  const timeline: TimelineYearGroup[] = Array.from(timelineMap.entries())
    .sort(([a], [b]) => fyStartYear(a) - fyStartYear(b))
    .map(([financialYear, events]) => ({
      financialYear,
      events,
    }));

  // Headline & 3-sentence summary
  const inc = data.filings.find((f) => f.form === 'Incorporation');
  const firstAccFy = sortedAccountFys[0];
  const firstAcc = firstAccFy ? accountsByFy.get(firstAccFy) : undefined;

  const headline = latestAcc
    ? `${data.company}: ${formatInr(latestAcc.revenueInr)} revenue in FY${latestAcc.financialYear}`
    : `${data.company}: Filings overview`;

  const s1 = inc
    ? `Incorporated on ${formatDate(inc.filed)}, ${data.company} currently has ${keyFigures.directors.names.length} director${keyFigures.directors.names.length === 1 ? '' : 's'} (${keyFigures.directors.names.join(', ') || 'none listed'}).`
    : `${data.company} has ${data.filings.length} filing${data.filings.length === 1 ? '' : 's'} in this file and ${keyFigures.directors.names.length} recorded director${keyFigures.directors.names.length === 1 ? '' : 's'}.`;

  let s2 = 'No accounts filings are present in this file.';
  if (firstAcc && latestAcc) {
    if (firstAcc.financialYear === latestAcc.financialYear) {
      s2 = `In FY${latestAcc.financialYear}${partYearFy === latestAcc.financialYear ? ' (a part year)' : ''}, the company reported revenue of ${formatInr(latestAcc.revenueInr)} and ${latestAcc.profitInr < 0 ? `a loss of ${formatInr(Math.abs(latestAcc.profitInr))}` : `a profit of ${formatInr(latestAcc.profitInr)}`}.`;
    } else {
      s2 = `Between FY${firstAcc.financialYear}${partYearFy === firstAcc.financialYear ? ' (a part year)' : ''} and FY${latestAcc.financialYear}, reported revenue moved from ${formatInr(firstAcc.revenueInr)} to ${formatInr(latestAcc.revenueInr)}, with latest ${latestAcc.profitInr < 0 ? `loss of ${formatInr(Math.abs(latestAcc.profitInr))}` : `profit of ${formatInr(latestAcc.profitInr)}`}.`;
    }
  }

  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const s3 =
    warningCount > 0
      ? `There ${warningCount === 1 ? 'is 1 item' : `are ${warningCount} items`} to check in the filings, including ${issues
          .filter((i) => i.severity === 'warning')
          .slice(0, 2)
          .map((i) => i.title.toLowerCase())
          .join(' and ')}.`
      : `All ${data.filings.length} filings in this file were processed without major data conflicts.`;

  return {
    companyName: data.company,
    headline,
    summarySentences: [s1, s2, s3],
    keyFigures,
    financialYears,
    timeline,
    issues,
    skippedRecords,
  };
}
