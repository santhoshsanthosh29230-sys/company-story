import { useState } from 'react';
import type { DataIssue } from '../lib/types';

interface IssuesListProps {
  issues: DataIssue[];
  onJumpToYear: (fy: string) => void;
}

export function IssuesList({ issues, onJumpToYear }: IssuesListProps) {
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<'all' | 'warning' | 'info'>('all');

  const toggleSource = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;
  const filtered =
    filter === 'all' ? issues : issues.filter((i) => i.severity === filter);

  return (
    <section className="section" id="things-to-check" aria-labelledby="issues-heading">
      <div className="section-header">
        <div>
          <h2 className="section-title" id="issues-heading">
            Things to check
          </h2>
          <p className="section-subtitle">
            Data anomalies, revisions, and gaps detected automatically in this file.
          </p>
        </div>

        {issues.length > 0 && (
          <div className="filter-pills" role="group" aria-label="Filter items">
            <button
              type="button"
              className="filter-pill"
              aria-pressed={filter === 'all'}
              onClick={() => setFilter('all')}
            >
              All ({issues.length})
            </button>
            <button
              type="button"
              className="filter-pill"
              aria-pressed={filter === 'warning'}
              onClick={() => setFilter('warning')}
            >
              Needs check ({warningCount})
            </button>
            <button
              type="button"
              className="filter-pill"
              aria-pressed={filter === 'info'}
              onClick={() => setFilter('info')}
            >
              Notes ({infoCount})
            </button>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <p className="section-subtitle">No items match this filter.</p>
      ) : (
        <div className="issues-list">
          {filtered.map((issue) => {
            const showSource = openIds.has(issue.id);
            const hasSources = issue.sourceFilingIds.length > 0;

            return (
              <article
                key={issue.id}
                className={`issue-card severity-${issue.severity}`}
              >
                <div className="issue-header">
                  <h3 className="issue-title">{issue.title}</h3>
                  <span
                    className={`badge ${
                      issue.severity === 'warning' ? 'badge-warning' : 'badge-info'
                    }`}
                  >
                    {issue.severity === 'warning' ? 'Needs check' : 'Note'}
                  </span>
                </div>

                <dl className="issue-body">
                  <div className="issue-row">
                    <dt>What we found</dt>
                    <dd>{issue.whatWeFound}</dd>
                  </div>
                  <div className="issue-row">
                    <dt>What we did</dt>
                    <dd>{issue.whatWeDid}</dd>
                  </div>
                  <div className="issue-row">
                    <dt>Why it matters</dt>
                    <dd>{issue.whyItMatters}</dd>
                  </div>
                </dl>

                {(issue.affectedYear || hasSources) && (
                  <div className="issue-footer">
                    {issue.affectedYear && (
                      <button
                        type="button"
                        className="btn btn-link btn-small"
                        onClick={() => onJumpToYear(issue.affectedYear!)}
                      >
                        Go to FY{issue.affectedYear} →
                      </button>
                    )}

                    {hasSources && (
                      <button
                        type="button"
                        className="btn btn-small"
                        aria-expanded={showSource}
                        onClick={() => toggleSource(issue.id)}
                      >
                        {showSource ? 'Hide source ID' : 'Show source ID'}
                      </button>
                    )}

                    {showSource &&
                      issue.sourceFilingIds.map((sid) => (
                        <span key={sid} className="filing-id-pill">
                          {sid}
                        </span>
                      ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
