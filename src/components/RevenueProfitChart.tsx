import { useState } from 'react';
import { formatInr } from '../lib/format';
import type { FinancialYearRow } from '../lib/types';

interface RevenueProfitChartProps {
  rows: FinancialYearRow[];
  highlightedYear: string | null;
}

function shortAmount(inr: number): string {
  const abs = Math.abs(inr);
  const sign = inr < 0 ? '-' : '';
  if (abs >= 10_000_000) return `${sign}₹${(abs / 10_000_000).toFixed(1)}cr`;
  if (abs >= 100_000) return `${sign}₹${(abs / 100_000).toFixed(0)}L`;
  if (abs === 0) return '₹0';
  return `${sign}₹${(abs / 1000).toFixed(0)}k`;
}

export function RevenueProfitChart({ rows, highlightedYear }: RevenueProfitChartProps) {
  const [view, setView] = useState<'chart' | 'table'>('chart');

  if (rows.length === 0) {
    return (
      <div className="chart-card">
        <p className="section-subtitle">No accounts filings are present in this file.</p>
      </div>
    );
  }

  let maxVal = 0;
  let minVal = 0;
  for (const r of rows) {
    if (!r.accounts) continue;
    maxVal = Math.max(maxVal, r.accounts.revenueInr, r.accounts.profitInr);
    minVal = Math.min(minVal, r.accounts.profitInr);
  }
  if (maxVal === 0 && minVal === 0) {
    maxVal = 100_000;
  }

  // Growth callout strictly from first FULL year (skipping part years like FY2016-17)
  const fullAccountRows = rows.filter((r) => r.accounts && !r.isPartYear);
  const firstFull = fullAccountRows[0];
  const lastFull = fullAccountRows[fullAccountRows.length - 1];
  const fullYearMultiple =
    firstFull?.accounts &&
    lastFull?.accounts &&
    firstFull.financialYear !== lastFull.financialYear &&
    firstFull.accounts.revenueInr > 0 &&
    lastFull.accounts.revenueInr > 0
      ? lastFull.accounts.revenueInr / firstFull.accounts.revenueInr
      : null;

  const paddingTop = maxVal * 0.16;
  const paddingBottom = minVal < 0 ? Math.abs(minVal) * 0.32 : 0;
  const domainMax = maxVal + paddingTop;
  const domainMin = minVal < 0 ? minVal - paddingBottom : 0;
  const domainRange = domainMax - domainMin || 1;

  const colWidth = 80;
  const padLeft = 58;
  const padRight = 20;
  const padTop = 26;
  const chartHeight = 238;
  const padBottom = 56;
  const svgWidth = Math.max(320, padLeft + rows.length * colWidth + padRight);
  const svgHeight = padTop + chartHeight + padBottom;

  const yOf = (val: number) =>
    padTop + ((domainMax - val) / domainRange) * chartHeight;

  const zeroY = yOf(0);
  const topTick = maxVal;
  const tickValues = [topTick, topTick / 2, 0];
  if (minVal < 0) tickValues.push(minVal);

  const hasUnitError = rows.some((r) => r.accounts?.isSuspectedUnitError);
  const hasPartYear = rows.some((r) => r.isPartYear);
  const hasGap = rows.some((r) => !r.accounts);

  return (
    <div>
      <div className="section-header">
        <div>
          <h2 className="section-title" id="financials-heading">
            Revenue and profit by financial year
          </h2>
          <p className="section-subtitle">
            All figures converted to rupees and displayed in ₹ lakh / crore.
          </p>
        </div>
        <div className="view-toggle" role="group" aria-label="Display view">
          <button
            type="button"
            aria-pressed={view === 'chart'}
            onClick={() => setView('chart')}
          >
            Chart
          </button>
          <button
            type="button"
            aria-pressed={view === 'table'}
            onClick={() => setView('table')}
          >
            Table
          </button>
        </div>
      </div>

      {view === 'chart' ? (
        <div className="chart-card">
          <div className="chart-topbar">
            <div className="chart-legend" aria-hidden="true">
              <span className="legend-item">
                <span className="legend-swatch rev" /> Revenue
              </span>
              <span className="legend-item">
                <span className="legend-swatch prof" /> Profit
              </span>
              <span className="legend-item">
                <span className="legend-swatch loss" /> Loss (hatched, below zero)
              </span>
              {hasGap && (
                <span className="legend-item">
                  <span className="legend-swatch gap" /> Missing year (gap)
                </span>
              )}
            </div>

            {fullYearMultiple !== null && firstFull && lastFull && (
              <span className="growth-callout tabular">
                {fullYearMultiple.toFixed(1)}× revenue (FY{firstFull.financialYear}–FY
                {lastFull.financialYear} full years)
              </span>
            )}
          </div>

          <div className="chart-svg-wrap">
            <svg
              width={svgWidth}
              height={svgHeight}
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              role="img"
              aria-labelledby="chart-title chart-desc"
              style={{ display: 'block', maxWidth: rows.length <= 10 ? '100%' : 'none' }}
            >
              <title id="chart-title">Revenue and profit by financial year</title>
              <desc id="chart-desc">
                Grouped bar chart showing annual revenue and profit or loss across {rows.length}{' '}
                financial years. Missing years are left blank. Losses are shown below the zero line
                with diagonal hatching.
              </desc>
              <defs>
                <pattern
                  id="loss-hatch"
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <rect width="6" height="6" fill="#fbf0f0" />
                  <line x1="0" y1="0" x2="0" y2="6" stroke="#8c2626" strokeWidth="2.4" />
                </pattern>
              </defs>

              {tickValues.map((tv, idx) => {
                const y = yOf(tv);
                const isZero = tv === 0;
                return (
                  <g key={idx}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={svgWidth - padRight}
                      y2={y}
                      stroke={isZero ? '#161b20' : '#e5e1d8'}
                      strokeWidth={isZero ? 1.5 : 1}
                      strokeDasharray={isZero ? undefined : '3 3'}
                    />
                    <text
                      x={padLeft - 10}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="#434b54"
                      className="tabular"
                    >
                      {shortAmount(tv)}
                    </text>
                  </g>
                );
              })}

              {rows.map((row, idx) => {
                const xCenter = padLeft + idx * colWidth + colWidth / 2;
                const isHl = highlightedYear === row.financialYear;

                if (!row.accounts) {
                  return (
                    <g key={row.financialYear}>
                      <rect
                        x={xCenter - 23}
                        y={padTop + 14}
                        width={46}
                        height={zeroY - padTop - 18}
                        fill="#f9f8f4"
                        stroke="#cfc9bc"
                        strokeWidth="1.2"
                        strokeDasharray="4 3"
                        rx="4"
                      />
                      <text
                        x={xCenter}
                        y={padTop + (zeroY - padTop) / 2 + 2}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="500"
                        fill="#646c75"
                      >
                        No data
                      </text>
                      <text
                        x={xCenter}
                        y={svgHeight - 32}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="600"
                        fill="#646c75"
                        className="tabular"
                      >
                        {row.financialYear}
                      </text>
                      <text
                        x={xCenter}
                        y={svgHeight - 17}
                        textAnchor="middle"
                        fontSize="10"
                        fill="#646c75"
                      >
                        (gap)
                      </text>
                    </g>
                  );
                }

                const acc = row.accounts;
                const revY = yOf(acc.revenueInr);
                const revH = Math.max(0, zeroY - revY);
                const isLoss = acc.profitInr < 0;
                const profY = isLoss ? zeroY : yOf(acc.profitInr);
                const profH = Math.max(
                  acc.profitInr === 0 ? 0 : 2.5,
                  Math.abs(yOf(acc.profitInr) - zeroY),
                );

                return (
                  <g key={row.financialYear}>
                    {isHl && (
                      <rect
                        x={xCenter - colWidth / 2 + 2}
                        y={padTop - 6}
                        width={colWidth - 4}
                        height={chartHeight + 50}
                        fill="#e9f2f6"
                        rx="6"
                      />
                    )}

                    <rect
                      x={xCenter - 21}
                      y={revY}
                      width={19}
                      height={revH}
                      fill="#184e68"
                      rx="3"
                    >
                      <title>{`FY${row.financialYear} revenue: ${formatInr(acc.revenueInr)}${
                        acc.isSuspectedUnitError
                          ? ` (suspected unit error; reported ${acc.reportedRevenue} ${acc.reportedUnit})`
                          : ''
                      }`}</title>
                    </rect>

                    <rect
                      x={xCenter + 2}
                      y={profY}
                      width={19}
                      height={profH}
                      fill={isLoss ? 'url(#loss-hatch)' : '#4e8098'}
                      stroke={isLoss ? '#8c2626' : 'none'}
                      strokeWidth={isLoss ? 1.2 : 0}
                      rx="3"
                    >
                      <title>{`FY${row.financialYear} ${isLoss ? 'loss' : 'profit'}: ${formatInr(
                        acc.profitInr,
                      )}`}</title>
                    </rect>

                    <text
                      x={xCenter - 11.5}
                      y={revY - 6}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="600"
                      fill="#161b20"
                      className="tabular"
                    >
                      {shortAmount(acc.revenueInr)}
                      {acc.isSuspectedUnitError ? '*' : ''}
                    </text>

                    {isLoss && (
                      <text
                        x={xCenter + 11.5}
                        y={profY + profH + 12}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="700"
                        fill="#8c2626"
                      >
                        Loss
                      </text>
                    )}

                    <text
                      x={xCenter}
                      y={svgHeight - 32}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill="#161b20"
                      className="tabular"
                    >
                      {row.financialYear}
                    </text>

                    {(row.isPartYear || acc.isSuspectedUnitError || acc.isRevised) && (
                      <text
                        x={xCenter}
                        y={svgHeight - 17}
                        textAnchor="middle"
                        fontSize="9.5"
                        fill={acc.isSuspectedUnitError ? '#7c4d06' : '#646c75'}
                        fontWeight={acc.isSuspectedUnitError ? '600' : '400'}
                      >
                        {acc.isSuspectedUnitError
                          ? '*Unit?'
                          : row.isPartYear
                            ? 'Part yr'
                            : 'Revised'}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <p className="chart-note">
            {hasUnitError &&
              '* Suspected unit error: reported value shown in Table view and Things to check below. '}
            {hasPartYear && 'Part year: excluded from full-year growth multiple. '}
            Switch to <strong>Table</strong> for exact figures and notes.
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <caption className="sr-only">
              Revenue, profit or loss, shareholder count, and notes by financial year
            </caption>
            <thead>
              <tr>
                <th scope="col">Financial Year</th>
                <th scope="col" className="num">
                  Revenue
                </th>
                <th scope="col" className="num">
                  Profit / Loss
                </th>
                <th scope="col">Annual return</th>
                <th scope="col">Notes</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const isHl = highlightedYear === row.financialYear;
                if (!row.accounts) {
                  return (
                    <tr
                      key={row.financialYear}
                      className={`is-gap${isHl ? ' is-highlighted' : ''}`}
                    >
                      <th scope="row">FY{row.financialYear}</th>
                      <td className="num">Not in file</td>
                      <td className="num">Not in file</td>
                      <td>
                        {row.hasAnnualReturn && row.shareholders !== null
                          ? `${row.shareholders} shareholders`
                          : 'Not in this file'}
                      </td>
                      <td>Visible gap — no accounts filing found</td>
                    </tr>
                  );
                }

                const acc = row.accounts;
                const isLoss = acc.profitInr < 0;

                return (
                  <tr
                    key={row.financialYear}
                    className={isHl ? 'is-highlighted' : undefined}
                  >
                    <th scope="row" className="tabular">
                      FY{row.financialYear}
                    </th>
                    <td className="num tabular">{formatInr(acc.revenueInr)}</td>
                    <td className="num tabular">
                      {isLoss ? (
                        <>
                          {formatInr(acc.profitInr)}
                          <span className="badge badge-loss">Loss</span>
                        </>
                      ) : (
                        formatInr(acc.profitInr)
                      )}
                    </td>
                    <td>
                      {row.hasAnnualReturn && row.shareholders !== null
                        ? `${row.shareholders} shareholder${row.shareholders === 1 ? '' : 's'}`
                        : 'Not in this file'}
                    </td>
                    <td>
                      {row.isPartYear && (
                        <span className="badge badge-info">Part year</span>
                      )}
                      {acc.isRevised && (
                        <span className="badge badge-info">Revised</span>
                      )}
                      {acc.isSuspectedUnitError && (
                        <span>
                          <span className="badge badge-warning">Suspected unit error</span>{' '}
                          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-muted)' }}>
                            Reported: {acc.reportedRevenue} {acc.reportedUnit} revenue,{' '}
                            {acc.reportedProfit} {acc.reportedUnit} profit
                          </span>
                        </span>
                      )}
                      {!row.isPartYear && !acc.isRevised && !acc.isSuspectedUnitError && '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
