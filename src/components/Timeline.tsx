import { formatDate } from '../lib/format';
import type { TimelineYearGroup } from '../lib/types';

interface TimelineProps {
  groups: TimelineYearGroup[];
  highlightedYear: string | null;
}

export function Timeline({ groups, highlightedYear }: TimelineProps) {
  return (
    <section className="section" id="timeline" aria-labelledby="timeline-heading">
      <div className="section-header">
        <div>
          <h2 className="section-title" id="timeline-heading">
            Year-by-year timeline
          </h2>
          <p className="section-subtitle">
            Events are grouped consistently by <strong>financial year (April to March)</strong>.
          </p>
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="section-subtitle">No timeline events to display.</p>
      ) : (
        <div className="timeline-list">
          {groups.map((group) => {
            const isHl = highlightedYear === group.financialYear;
            return (
              <article
                key={group.financialYear}
                id={`fy-${group.financialYear}`}
                className={`timeline-year${isHl ? ' is-highlighted' : ''}`}
              >
                <div className="timeline-year-side">
                  <h3 className="timeline-year-label tabular">FY{group.financialYear}</h3>
                  <span className="timeline-count">
                    {group.events.length} filing{group.events.length === 1 ? '' : 's'}
                  </span>
                </div>
                <ul className="timeline-events">
                  {group.events.map((ev) => (
                    <li key={`${ev.id}-${ev.form}`} className="timeline-event">
                      <div className="timeline-event-top">
                        <span className="timeline-event-title">{ev.title}</span>
                        <span className="timeline-event-tag">{ev.form}</span>
                        <span className="timeline-event-meta tabular">
                          Filed {formatDate(ev.filedDate)}
                        </span>
                      </div>
                      <div className="timeline-event-detail">{ev.detail}</div>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
