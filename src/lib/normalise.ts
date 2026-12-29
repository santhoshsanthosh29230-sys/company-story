import type {
  AccountsFiling,
  AnnualReturnFiling,
  CurrencyUnit,
  NormalisedAccounts,
  ValidFiling,
} from './types';

export interface DuplicateIdInfo {
  id: string;
  count: number;
  financialYear: string | null;
}

export interface NormalisedData {
  company: string;
  filings: ValidFiling[];
  duplicateIds: DuplicateIdInfo[];
  accountsByFy: Map<string, NormalisedAccounts>;
  annualReturnsByFy: Map<string, AnnualReturnFiling>;
}

const UNIT_MULTIPLIER: Record<CurrencyUnit, number> = {
  rupees: 1,
  lakhs: 100_000,
  crores: 10_000_000,
};

export function toInr(value: number, unit: CurrencyUnit): number {
  return Math.round(value * UNIT_MULTIPLIER[unit]);
}

export function normaliseFilings(
  company: string,
  rawFilings: ValidFiling[],
): NormalisedData {
  // 1. Deduplicate by filing ID
  const seenById = new Map<string, ValidFiling>();
  const countById = new Map<string, number>();

  for (const filing of rawFilings) {
    countById.set(filing.id, (countById.get(filing.id) ?? 0) + 1);
    if (!seenById.has(filing.id)) {
      seenById.set(filing.id, filing);
    }
  }

  const duplicateIds: DuplicateIdInfo[] = [];
  for (const [id, count] of countById.entries()) {
    if (count > 1) {
      const first = seenById.get(id)!;
      duplicateIds.push({
        id,
        count,
        financialYear: first.financial_year,
      });
    }
  }

  // Sort deduplicated filings chronologically by filed date, then id
  const filings = Array.from(seenById.values()).sort((a, b) => {
    const dateCmp = a.filed.localeCompare(b.filed);
    return dateCmp !== 0 ? dateCmp : a.id.localeCompare(b.id);
  });

  // 2. Group Accounts by financial_year and resolve revisions
  const accountsGrouped = new Map<string, AccountsFiling[]>();
  const annualReturnsByFy = new Map<string, AnnualReturnFiling>();

  for (const filing of filings) {
    if (filing.form === 'Accounts') {
      const list = accountsGrouped.get(filing.financial_year) ?? [];
      list.push(filing);
      accountsGrouped.set(filing.financial_year, list);
    } else if (filing.form === 'Annual return') {
      // Keep latest filed annual return for that FY
      const existing = annualReturnsByFy.get(filing.financial_year);
      if (!existing || filing.filed >= existing.filed) {
        annualReturnsByFy.set(filing.financial_year, filing);
      }
    }
  }

  const accountsByFy = new Map<string, NormalisedAccounts>();
  for (const [fy, list] of accountsGrouped.entries()) {
    // Sort by filed date ascending
    const sorted = [...list].sort((a, b) => a.filed.localeCompare(b.filed));
    // Prefer explicitly marked "Revised" filing, otherwise latest filed
    const revisedIdx = sorted.findIndex((f) =>
      f.note?.toLowerCase().includes('revised'),
    );
    const chosen =
      revisedIdx >= 0 ? sorted[revisedIdx]! : sorted[sorted.length - 1]!;
    const original = sorted.length > 1 ? sorted[0] : undefined;

    const revenueInr = toInr(chosen.revenue, chosen.unit);
    const profitInr = toInr(chosen.profit, chosen.unit);

    const norm: NormalisedAccounts = {
      financialYear: fy,
      filingId: chosen.id,
      filedDate: chosen.filed,
      revenueInr,
      profitInr,
      reportedUnit: chosen.unit,
      reportedRevenue: chosen.revenue,
      reportedProfit: chosen.profit,
      isRevised: sorted.length > 1,
      isSuspectedUnitError: false,
      ...(original && original.id !== chosen.id
        ? {
            originalFiling: {
              id: original.id,
              filedDate: original.filed,
              revenueInr: toInr(original.revenue, original.unit),
              profitInr: toInr(original.profit, original.unit),
            },
          }
        : {}),
    };

    accountsByFy.set(fy, norm);
  }

  return {
    company,
    filings,
    duplicateIds,
    accountsByFy,
    annualReturnsByFy,
  };
}
