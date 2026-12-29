# Filings Story — filesure.in

A static, browser-only web app that turns a company's filings JSON into a plain-English story a business owner can understand in one minute.

## Architecture

Pure, typed, company-agnostic layers under `src/lib/`:

```text
raw JSON / unknown
   └─► parse.ts         (validate structure, normalise dates, skip bad records)
        └─► normalise.ts    (deduplicate IDs, convert all money to INR, resolve revisions)
             └─► detectIssues.ts (general rules for gaps, unit errors, loan order, etc.)
                  └─► storyModel.ts (headline, 3-sentence summary, KPIs, FY table, timeline)
                       └─► UI (src/App.tsx, src/components/*)
```

The UI never reads raw JSON directly, and no rules are tied to specific filing IDs or company names.

## Data Decisions & Reasoning

1. **Duplicate filing IDs**: Normalised dates (`DD/MM/YYYY` and `YYYY-MM-DD`) are compared and duplicate IDs (e.g. `S1081`) are deduplicated to avoid double-counting.
2. **Currency normalisation**: All amounts are converted to exact INR (`rupees × 1`, `lakhs × 1,00,000`, `crores × 1,00,00,000`) and displayed in `₹ lakh` or `₹ crore` with tabular numerals.
3. **Revised accounts**: When a financial year has multiple `Accounts` filings, the explicitly marked `"Revised"` filing (or latest filed date) is used and the original filing values are preserved in *Things to check*.
4. **Missing accounts years**: Gaps (e.g. FY2020-21) remain visibly empty in both the chart and table — never interpolated.
5. **Suspected unit error**: General rule checks whether a `lakhs` filing's revenue is `< 10%` of both immediate neighbours and whether scaling by `100×` brings it within `0.3×` of the previous year and `3.0×` of the next year. Both the corrected and reported values are shown.
6. **Loan date conflict**: If a `Loan repaid` filing is dated before a matching `Loan registered` filing, neither is silently modified; it is flagged as needing verification.
7. **Absent annual returns**: Reported as `"not in this file"`, never `"not filed"`.
8. **Latest / pending FY accounts**: Noted as not in this file without calling it a filing default.
9. **COVID-era extensions**: FY2019-20 accounts filed in January 2021 are not flagged as late.
10. **Part-year incorporation**: If incorporated after 15 April of the first accounts FY, that year is marked as a part year so growth from it is not treated as like-for-like.

## Assumptions & Limits

- All processing happens client-side in the browser; no backend or data upload to external servers.
- Financial year grouping is April–March throughout the timeline and table.
- Because the dataset only contains filing metadata and summary figures, the app never invents causes for revenue or profit changes.

## Commands

```bash
npm run dev     # Start local dev server
npm test        # Run Vitest unit tests
npm run build   # Typecheck and build static bundle to dist/
```
