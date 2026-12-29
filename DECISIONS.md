# Decisions Log

| Date | Decision | Status | Notes |
| --- | --- | --- | --- |
| 2026-12-28 | Separate 4-layer pure TypeScript pipeline (`parse` → `normalise` → `detectIssues` → `storyModel`) | Implemented | Tested with Vitest; UI never reads raw JSON. |
| 2026-12-28 | Group timeline events consistently by Financial Year (April to March) | Implemented | Clearly labelled in the timeline subtitle. |
| 2026-12-28 | General suspected unit-error detection rule (`< 10%` of both neighbours, `100×` in `[0.3× prev, 3.0× next]`) | Implemented | Preserves reported value and flags in chart, table, and issues list. |
| 2026-12-28 | Pure SVG accessible chart with hatched loss bars + Table toggle | Implemented | No chart library bloat; losses readable without relying on colour. |
| 2026-12-28 | Client-side JSON upload/paste panel with "Back to sample" | Implemented | Handles invalid JSON, empty files, skipped bad records, 50 years, 1,000+ filings. |
