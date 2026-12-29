import { useMemo, useState } from 'react';
import sampleData from './data/filings.json';
import { DataInputPanel } from './components/DataInputPanel';
import { IssuesList } from './components/IssuesList';
import { RevenueProfitChart } from './components/RevenueProfitChart';
import { Timeline } from './components/Timeline';
import { detectIssues } from './lib/detectIssues';
import { formatDate, formatInr } from './lib/format';
import { normaliseFilings } from './lib/normalise';
import { parseFilingsJson, validateFilingsData } from './lib/parse';
import { buildStoryModel } from './lib/storyModel';
import type { ParseResult } from './lib/types';

function computeStoryFromParse(result: ParseResult) {
  if (!result.ok) return null;
  const normalised = normaliseFilings(result.company, result.filings);
  const detection = detectIssues(normalised);
  return buildStoryModel(normalised, detection, result.skippedRecords);
}

export function App() {
  const [rawCustomText, setRawCustomText] = useState<string | null>(null);
  const [showInput, setShowInput] = useState(false);
  const [highlightedYear, setHighlightedYear] = useState<string | null>(null);

  const parseResult: ParseResult = useMemo(() => {
    if (rawCustomText === null) {
      return validateFilingsData(sampleData);
    }
    return parseFilingsJson(rawCustomText);
  }, [rawCustomText]);

  const story = useMemo(() => computeStoryFromParse(parseResult), [parseResult]);

  const handleLoadJson = (text: string) => {
    setRawCustomText(text);
    setHighlightedYear(null);
    const check = parseFilingsJson(text);
    if (check.ok) {
      setShowInput(false);
    }
  };

  const handleResetSample = () => {
    setRawCustomText(null);
    setHighlightedYear(null);
    setShowInput(false);
  };

  const handleJumpToYear = (fy: string) => {
    setHighlightedYear(fy);
    const el = document.getElementById(`fy-${fy}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const isCustom = rawCustomText !== null;
  const warningCount = story
    ? story.issues.filter((i) => i.severity === 'warning').length
    : 0;
  const fySpan =
    story && story.financialYears.length > 0
      ? `FY${story.financialYears[0]!.financialYear}–FY${
          story.financialYears[story.financialYears.length - 1]!.financialYear
        }`
      : null;

  return (
    <div className="page-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="site-header">
        <div className="container header-inner">
          <a href="#main-content" className="brand">
            <span className="brand-mark" aria-hidden="true">
              F
            </span>
            <span className="brand-text">
              <span className="brand-name">filesure.in</span>
              <span className="brand-tag">Filings Story</span>
            </span>
          </a>

          <div className="header-actions">
            {isCustom && (
              <button type="button" className="btn" onClick={handleResetSample}>
                Back to sample
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              aria-expanded={showInput}
              onClick={() => setShowInput((v) => !v)}
            >
              {showInput ? 'Hide JSON input' : 'Upload / paste JSON'}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="main-content">
        <div className="container">
          {showInput && (
            <DataInputPanel
              onLoadJson={handleLoadJson}
              onResetSample={handleResetSample}
              isUsingCustomData={isCustom}
              onClose={() => setShowInput(false)}
            />
          )}

          {!parseResult.ok && (
            <div className="error-banner" role="alert">
              <h2>{parseResult.errorTitle}</h2>
              <p>
                <strong>What went wrong:</strong> {parseResult.errorMessage}
              </p>
              <p>
                <strong>How to fix it:</strong> {parseResult.howToFix}
              </p>
              <button
                type="button"
                className="btn"
                style={{ marginTop: 'var(--space-2)' }}
                onClick={handleResetSample}
              >
                Back to sample
              </button>
            </div>
          )}

          {story && (
            <>
              {story.skippedRecords.length > 0 && (
                <div className="skipped-banner" role="status">
                  <strong>
                    {story.skippedRecords.length} filing record
                    {story.skippedRecords.length === 1 ? ' was' : 's were'} skipped due to
                    validation errors.
                  </strong>{' '}
                  The remaining valid records are shown below.
                  <ul>
                    {story.skippedRecords.slice(0, 10).map((rec) => (
                      <li key={`${rec.index}-${rec.id ?? 'noid'}`}>
                        Row {rec.index + 1}
                        {rec.id ? ` (${rec.id})` : ''}: {rec.reason}
                      </li>
                    ))}
                    {story.skippedRecords.length > 10 && (
                      <li>…and {story.skippedRecords.length - 10} more skipped record(s).</li>
                    )}
                  </ul>
                </div>
              )}

              {/* 1. Headline and 3-sentence plain-English summary */}
              <section className="hero" aria-labelledby="page-headline">
                <div className="eyebrow-row">
                  <span className="eyebrow-pill">
                    {isCustom ? 'Uploaded filings' : 'Sample company dossier'}
                  </span>
                  {fySpan && (
                    <span className="eyebrow-meta tabular">
                      {fySpan} · April–March financial years
                    </span>
                  )}
                </div>

                <h1 className="headline" id="page-headline">
                  {story.headline}
                </h1>

                <div className="summary-box">
                  <p className="summary-eyebrow">In one minute</p>
                  <ol className="summary-list">
                    {story.summarySentences.map((sentence, idx) => (
                      <li key={idx}>
                        <span className="summary-num tabular" aria-hidden="true">
                          {idx + 1}
                        </span>
                        <span>{sentence}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </section>

              {/* 2. Key figures */}
              <section aria-labelledby="key-figures-heading">
                <h2 className="sr-only" id="key-figures-heading">
                  Key figures
                </h2>
                <div className="kpi-grid">
                  <div className="kpi-card is-primary">
                    <span className="kpi-label">Latest revenue</span>
                    <span className="kpi-value tabular">
                      {story.keyFigures.latestRevenue
                        ? formatInr(story.keyFigures.latestRevenue.amountInr)
                        : '—'}
                    </span>
                    <span className="kpi-meta tabular">
                      {story.keyFigures.latestRevenue
                        ? `FY${story.keyFigures.latestRevenue.financialYear}${
                            story.keyFigures.latestRevenue.isSuspectedUnitError
                              ? ' · Suspected unit error'
                              : ''
                          }`
                        : 'No accounts in file'}
                    </span>
                  </div>

                  <div
                    className={`kpi-card${
                      story.keyFigures.latestProfit?.isLoss ? ' is-loss-card' : ''
                    }`}
                  >
                    <span className="kpi-label">
                      {story.keyFigures.latestProfit?.isLoss ? 'Latest loss' : 'Latest profit'}
                    </span>
                    <span
                      className={`kpi-value tabular${
                        story.keyFigures.latestProfit?.isLoss ? ' is-loss' : ''
                      }`}
                    >
                      {story.keyFigures.latestProfit
                        ? formatInr(story.keyFigures.latestProfit.amountInr)
                        : '—'}
                    </span>
                    <span className="kpi-meta tabular">
                      {story.keyFigures.latestProfit
                        ? `FY${story.keyFigures.latestProfit.financialYear}${
                            story.keyFigures.latestProfit.isLoss ? ' · Loss' : ''
                          }`
                        : 'No accounts in file'}
                    </span>
                  </div>

                  <div className="kpi-card">
                    <span className="kpi-label">Directors</span>
                    <span className="kpi-value tabular">
                      {story.keyFigures.directors.names.length}
                    </span>
                    <span className="kpi-meta">
                      {story.keyFigures.directors.names.length > 0
                        ? `${story.keyFigures.directors.names.join(', ')}${
                            story.keyFigures.directors.asOf
                              ? ` (as of ${formatDate(story.keyFigures.directors.asOf)})`
                              : ''
                          }`
                        : 'None listed in file'}
                    </span>
                  </div>

                  <div className="kpi-card">
                    <span className="kpi-label">Shareholders</span>
                    <span className="kpi-value tabular">
                      {story.keyFigures.shareholders ? story.keyFigures.shareholders.count : '—'}
                    </span>
                    <span className="kpi-meta tabular">
                      {story.keyFigures.shareholders
                        ? `FY${story.keyFigures.shareholders.financialYear} annual return`
                        : 'No annual return in file'}
                    </span>
                  </div>
                </div>
              </section>

              {/* Quick section jump bar */}
              <nav className="jump-nav" aria-label="Jump to section">
                <a className="jump-pill" href="#financials">
                  Revenue &amp; profit
                </a>
                <a className="jump-pill" href="#timeline">
                  Timeline ({story.timeline.length} yrs)
                </a>
                <a className="jump-pill" href="#things-to-check">
                  Things to check
                  {warningCount > 0 && (
                    <span className="jump-count tabular">{warningCount}</span>
                  )}
                </a>
              </nav>

              {/* 3. Revenue and profit by financial year */}
              <section className="section" id="financials" aria-labelledby="financials-heading">
                <RevenueProfitChart
                  rows={story.financialYears}
                  highlightedYear={highlightedYear}
                />
              </section>

              {/* 4. Year-by-year timeline */}
              <Timeline groups={story.timeline} highlightedYear={highlightedYear} />

              {/* 5. Things to check */}
              <IssuesList issues={story.issues} onJumpToYear={handleJumpToYear} />
            </>
          )}
        </div>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <span>filesure.in · Filings Story</span>
          <span>
            All data stays in your browser. Sample company and figures are made up.
          </span>
        </div>
      </footer>
    </div>
  );
}
