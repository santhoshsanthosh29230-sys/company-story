export type CurrencyUnit = 'rupees' | 'lakhs' | 'crores';

export type FilingForm =
  | 'Incorporation'
  | 'Accounts'
  | 'Annual return'
  | 'Share allotment'
  | 'Loan registered'
  | 'Loan repaid'
  | 'Director left'
  | 'Director joined';

export interface BaseFiling {
  id: string;
  form: FilingForm;
  filed: string; // Normalised ISO YYYY-MM-DD
  financial_year: string | null;
}

export interface IncorporationFiling extends BaseFiling {
  form: 'Incorporation';
  directors: string[];
  capital_inr: number;
}

export interface AccountsFiling extends BaseFiling {
  form: 'Accounts';
  financial_year: string;
  unit: CurrencyUnit;
  revenue: number;
  profit: number;
  note?: string;
}

export interface AnnualReturnFiling extends BaseFiling {
  form: 'Annual return';
  financial_year: string;
  shareholders: number;
}

export interface ShareAllotmentFiling extends BaseFiling {
  form: 'Share allotment';
  shares: number;
  raised_inr: number;
}

export interface LoanFiling extends BaseFiling {
  form: 'Loan registered' | 'Loan repaid';
  lender: string;
  amount_inr: number;
}

export interface DirectorChangeFiling extends BaseFiling {
  form: 'Director left' | 'Director joined';
  name: string;
}

export type ValidFiling =
  | IncorporationFiling
  | AccountsFiling
  | AnnualReturnFiling
  | ShareAllotmentFiling
  | LoanFiling
  | DirectorChangeFiling;

export interface SkippedRecord {
  index: number;
  id?: string;
  reason: string;
}

export type ParseResult =
  | {
      ok: true;
      company: string;
      filings: ValidFiling[];
      skippedRecords: SkippedRecord[];
    }
  | {
      ok: false;
      errorTitle: string;
      errorMessage: string;
      howToFix: string;
    };

export interface NormalisedAccounts {
  financialYear: string;
  filingId: string;
  filedDate: string;
  revenueInr: number;
  profitInr: number;
  reportedUnit: CurrencyUnit;
  reportedRevenue: number;
  reportedProfit: number;
  isRevised: boolean;
  originalFiling?: {
    id: string;
    filedDate: string;
    revenueInr: number;
    profitInr: number;
  };
  isSuspectedUnitError: boolean;
  correctedFromUnit?: CurrencyUnit;
}

export interface TimelineEvent {
  id: string;
  form: FilingForm;
  filedDate: string;
  financialYear: string;
  title: string;
  detail: string;
}

export interface TimelineYearGroup {
  financialYear: string;
  events: TimelineEvent[];
}

export type IssueSeverity = 'warning' | 'info';

export interface DataIssue {
  id: string;
  severity: IssueSeverity;
  title: string;
  whatWeFound: string;
  whatWeDid: string;
  whyItMatters: string;
  affectedYear: string | null;
  sourceFilingIds: string[];
}

export interface FinancialYearRow {
  financialYear: string;
  accounts: NormalisedAccounts | null;
  isPartYear: boolean;
  hasAnnualReturn: boolean;
  shareholders: number | null;
}

export interface KeyFigures {
  latestRevenue: {
    amountInr: number;
    financialYear: string;
    isSuspectedUnitError: boolean;
  } | null;
  latestProfit: {
    amountInr: number;
    financialYear: string;
    isLoss: boolean;
  } | null;
  directors: {
    names: string[];
    asOf: string;
  };
  shareholders: {
    count: number;
    financialYear: string;
  } | null;
}

export interface CompanyStory {
  companyName: string;
  headline: string;
  summarySentences: [string, string, string];
  keyFigures: KeyFigures;
  financialYears: FinancialYearRow[];
  timeline: TimelineYearGroup[];
  issues: DataIssue[];
  skippedRecords: SkippedRecord[];
}
