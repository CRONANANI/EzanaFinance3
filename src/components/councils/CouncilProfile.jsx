/**
 * A council's page as its reader may see it. It draws what the server sent (councilView,
 * lib/councils/model.js): a closed part is not in the answer. Used by the page, by the preview of
 * whoever keeps it, and by demonstrations.
 */
import { SummaryMetric, SummaryMetrics } from '@/components/ds/SummaryMetric';
import { STATES } from '@/lib/councils/model';
import { fmtDrawdown, fmtPct, fmtPctSigned, fmtRatio } from '@/lib/council-rankings-model';
import p from '@/components/professional/professional.module.css';
import { CouncilState } from './Directory';
import s from './councils.module.css';

const day = (v) =>
  v && Number.isFinite(Date.parse(v))
    ? new Date(v).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '';
const Out = ({ href, children }) => (
  <a className={p.link} href={href} target="_blank" rel="noopener noreferrer nofollow ugc">
    {children}
  </a>
);

export function CouncilProfile({ view, as: Heading = 'h1', actions = null }) {
  const m = view.performance;
  return (
    <div className={p.view}>
      <header className={s.top}>
        <div>
          <Heading className={p.name}>{view.name}</Heading>
          <p className={p.headline}>{view.university}</p>
          <p className={p.muted}>{[view.region, view.country].filter(Boolean).join(', ')}</p>
          <p style={{ margin: '8px 0 0' }}>
            <CouncilState state={view.state} />
          </p>
          <p className={p.muted}>{STATES[view.state].text}</p>
        </div>
        {actions}
      </header>
      {m ? (
        <section>
          <h2 className={p.title}>Performance</h2>
          <SummaryMetrics label="Reported ratios">
            <SummaryMetric label="Return" context={m.period_label || 'Period not given'}>
              {fmtPctSigned(m.roi_pct)}
            </SummaryMetric>
            <SummaryMetric label="Sharpe ratio">{fmtRatio(m.sharpe)}</SummaryMetric>
            <SummaryMetric label="Volatility">{fmtPct(m.volatility_pct)}</SummaryMetric>
            <SummaryMetric label="Largest drawdown">
              {fmtDrawdown(m.max_drawdown_pct)}
            </SummaryMetric>
          </SummaryMetrics>
          <p className={p.muted}>
            {m.self_reported === false
              ? 'From the council’s records on Ezana.'
              : 'Reported by the council. Not checked by Ezana.'}{' '}
            Ratios only, never amounts or holdings.
          </p>
        </section>
      ) : null}
      <div className={p.cols}>
        <div className={p.stack}>
          {view.about ? (
            <section>
              <h2 className={p.title}>About</h2>
              <p className={p.prose}>{view.about}</p>
            </section>
          ) : null}
          {view.mandate ? (
            <section>
              <h2 className={p.title}>Investment mandate</h2>
              <p className={p.prose}>{view.mandate}</p>
            </section>
          ) : null}
          {view.research ? (
            <section>
              <h2 className={p.title}>Research</h2>
              <ul className={p.list}>
                {view.research.map((w) => (
                  <li key={w.title + w.published}>
                    <h3 className={p.itemTitle}>
                      {w.link ? <Out href={w.link}>{w.title}</Out> : w.title}
                    </h3>
                    <p className={p.muted}>
                      {[w.kind, w.author, day(w.published)].filter(Boolean).join(', ')}
                    </p>
                    {w.summary ? <p className={p.prose}>{w.summary}</p> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {view.competitions ? (
            <section>
              <h2 className={p.title}>Competitions</h2>
              <ul className={p.list}>
                {view.competitions.map((c) => (
                  <li key={c.name + c.team}>
                    <h3 className={p.itemTitle}>{c.name}</h3>
                    <p className={p.muted}>
                      {[
                        c.rank ? `Ranked ${c.rank} of ${c.field}` : 'Took part',
                        `Team ${c.team}`,
                        day(c.ended),
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {view.state === 'unclaimed' ? (
            <p className={p.note}>
              Once someone from the council claims this page, they decide what it says.
            </p>
          ) : null}
        </div>
        <div className={p.stack}>
          {view.recruitment ? (
            <section>
              <h2 className={p.title}>Apply</h2>
              <ul className={p.list}>
                {view.recruitment.map((f) => (
                  <li key={f.slug}>
                    <h3 className={p.itemTitle}>
                      <a href={`/apply/${f.slug}`}>{f.title}</a>
                    </h3>
                    {f.closes ? <p className={p.muted}>Closes {day(f.closes)}</p> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {view.fund || view.specializations.length || view.collaborating ? (
            <section>
              <h2 className={p.title}>At a glance</h2>
              {view.fund ? <p className={p.prose}>{view.fund}</p> : null}
              {view.specializations.length ? (
                <p className={p.muted}>{view.specializations.join(', ')}</p>
              ) : null}
              {view.collaborating ? (
                <p className={p.muted}>Open to working with other councils</p>
              ) : null}
            </section>
          ) : null}
          {view.people ? (
            <section>
              <h2 className={p.title}>People</h2>
              <ul className={p.list}>
                {view.people.map((x) => (
                  <li key={x.name + x.title}>
                    <h3 className={p.itemTitle}>{x.name}</h3>
                    <p className={p.muted}>{x.title}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {view.website ? (
            <section>
              <h2 className={p.title}>Website</h2>
              <Out href={view.website}>{new URL(view.website).hostname}</Out>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
