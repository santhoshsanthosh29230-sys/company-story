import { describe, expect, it } from 'vitest';
import sampleData from '../data/filings.json';
import { detectIssues } from './detectIssues';
import { formatInr } from './format';
import { normaliseFilings } from './normalise';
import { parseFilingsJson, validateFilingsData } from './parse';
import { buildStoryModel } from './storyModel';

function runPipeline(input: unknown) {
  const parsed = validateFilingsData(input);
  if (!parsed.ok) throw new Error(parsed.errorMessage);
  const norm = normaliseFilings(parsed.company, parsed.filings);
  const detected = detectIssues(norm);
  return buildStoryModel(norm, detected, parsed.skippedRecords);
}

describe('Data pipeline on sample filings.json', () => {
  const story = runPipeline(sampleData);

  it('deduplicates S1081 with different date formats', () => {
    const dupIssue = story.issues.find((i) => i.id.startsWith('duplicate-'));
    expect(dupIssue).toBeDefined();
    expect(dupIssue?.sourceFilingIds).toContain('S1081');
  });

  it('converts all money to INR and formats in lakh/crore', () => {
    expect(formatInr(1_840_000)).toBe('₹18.40 lakh');
    expect(formatInr(63_800_000)).toBe('₹6.38 crore');
    expect(formatInr(-310_000)).toBe('-₹3.10 lakh');
  });

  it('uses revised accounts for FY2021-22 and records original', () => {
    const fy2122 = story.financialYears.find((r) => r.financialYear === '2021-22');
    expect(fy2122?.accounts?.isRevised).toBe(true);
    expect(fy2122?.accounts?.revenueInr).toBe(41_290_000);
    expect(fy2122?.accounts?.originalFiling?.revenueInr).toBe(40_290_000);
  });

  it('leaves a visible gap for FY2020-21', () => {
    const fy2021 = story.financialYears.find((r) => r.financialYear === '2020-21');
    expect(fy2021).toBeDefined();
    expect(fy2021?.accounts).toBeNull();
    expect(story.issues.some((i) => i.id === 'missing-accounts-2020-21')).toBe(true);
  });

  it('detects suspected unit error in FY2023-24 with general rule', () => {
    const fy2324 = story.financialYears.find((r) => r.financialYear === '2023-24');
    expect(fy2324?.accounts?.isSuspectedUnitError).toBe(true);
    expect(fy2324?.accounts?.revenueInr).toBe(89_100_000);
    expect(fy2324?.accounts?.reportedRevenue).toBe(8.91);
    expect(fy2324?.accounts?.reportedUnit).toBe('lakhs');
  });

  it('flags loan repaid before loan registered without silently fixing it', () => {
    const loanIssue = story.issues.find((i) => i.id.startsWith('loan-order-'));
    expect(loanIssue).toBeDefined();
    expect(loanIssue?.title).toContain('Loan status needs checking');
  });

  it('marks absent annual returns as not in this file', () => {
    const arIssue = story.issues.find((i) => i.id === 'absent-annual-returns');
    expect(arIssue).toBeDefined();
    expect(arIssue?.whatWeDid).toContain('not in this file');
  });

  it('mentions FY2025-26 accounts not in file without calling it a default', () => {
    const pendingIssue = story.issues.find((i) => i.id === 'pending-accounts-2025-26');
    expect(pendingIssue).toBeDefined();
    expect(pendingIssue?.title).not.toContain('default');
  });

  it('marks FY2016-17 as a part year', () => {
    const fy1617 = story.financialYears.find((r) => r.financialYear === '2016-17');
    expect(fy1617?.isPartYear).toBe(true);
  });

  it('computes current directors accurately', () => {
    expect(story.keyFigures.directors.names).toEqual(['Meera Joshi', 'Farah Khan']);
  });
});

describe('Input validation & edge cases', () => {
  it('handles empty input', () => {
    const res = parseFilingsJson('   ');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errorTitle).toBe('Empty input');
  });

  it('handles empty filings list', () => {
    const res = validateFilingsData({ company: 'Empty Co', filings: [] });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errorTitle).toBe('No filings found');
  });

  it('handles invalid JSON', () => {
    const res = parseFilingsJson('{ bad json');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errorTitle).toBe('Invalid JSON');
  });

  it('handles wrong structure and wrong types', () => {
    expect(validateFilingsData([1, 2, 3]).ok).toBe(false);
    expect(validateFilingsData({ company: 123, filings: [] }).ok).toBe(false);
    expect(validateFilingsData({ company: 'Ok', filings: 'not-array' }).ok).toBe(false);
  });

  it('skips bad records (unknown form, unknown unit, bad date) and renders the rest', () => {
    const res = validateFilingsData({
      company: 'Test Co',
      filings: [
        { id: 'F1', form: 'UnknownForm', filed: '2022-01-01', financial_year: null },
        { id: 'F2', form: 'Accounts', filed: '2022-02-30', financial_year: '2021-22', unit: 'lakhs', revenue: 10, profit: 1 },
        { id: 'F3', form: 'Accounts', filed: '2022-10-01', financial_year: '2021-22', unit: 'millions', revenue: 10, profit: 1 },
        { id: 'F4', form: 'Accounts', filed: '2022-10-01', financial_year: '2021-22', unit: 'lakhs', revenue: 10, profit: 1 },
      ],
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.filings).toHaveLength(1);
      expect(res.skippedRecords).toHaveLength(3);
    }
  });

  it('handles only one year, all losses, and zero values', () => {
    const oneYear = runPipeline({
      company: 'Single Year Co',
      filings: [
        { id: 'A1', form: 'Accounts', filed: '2024-10-01', financial_year: '2023-24', unit: 'lakhs', revenue: 0, profit: -12 },
      ],
    });
    expect(oneYear.financialYears).toHaveLength(1);
    expect(oneYear.keyFigures.latestProfit?.isLoss).toBe(true);
    expect(oneYear.keyFigures.latestRevenue?.amountInr).toBe(0);
  });

  it('handles 1,000+ filings and 50 years with long names', () => {
    const longCompany = 'A'.repeat(120) + ' Private Limited';
    const longDirector = 'B'.repeat(100);
    const filings = [
      { id: 'INC', form: 'Incorporation', filed: '1975-05-01', financial_year: null, directors: [longDirector], capital_inr: 100000 },
      ...Array.from({ length: 50 }, (_, i) => {
        const y = 1975 + i;
        return {
          id: `ACC-${y}`,
          form: 'Accounts',
          filed: `${y + 1}-10-15`,
          financial_year: `${y}-${String((y + 1) % 100).padStart(2, '0')}`,
          unit: 'lakhs',
          revenue: 50 + i * 5,
          profit: i % 5 === 0 ? -5 : 10,
        };
      }),
      ...Array.from({ length: 1000 }, (_, idx) => ({
        id: `S-${idx}`,
        form: 'Share allotment',
        filed: '2023-05-01',
        financial_year: null,
        shares: 100,
        raised_inr: 10000,
      })),
    ];
    const story = runPipeline({ company: longCompany, filings });
    expect(story.financialYears).toHaveLength(50);
    expect(story.companyName).toBe(longCompany);
    expect(story.keyFigures.directors.names[0]).toBe(longDirector);
  });
});
