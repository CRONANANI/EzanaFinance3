/**
 * A professional profile as its reader may see it. It draws exactly what the server sent
 * (viewOf, lib/professional/model.js): a closed part is not in the answer, so there is nothing here
 * to hide. Used by the page, by a private link and by the owner's preview.
 */
import { VERIFIED_BY } from '@/lib/professional/model';
import s from './professional.module.css';

const day = (v) => {
  const t = Date.parse(v);
  return Number.isFinite(t)
    ? new Date(t).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    : '';
};
const years = (e) => [e.from, e.to].filter(Boolean).join(' to ');
const line = (...parts) => parts.filter(Boolean).join(', ');

function Part({ title, note, children }) {
  return (
    <section className={s.part}>
      <h2 className={s.title}>{title}</h2>
      {children}
      {note ? <p className={s.muted}>{note}</p> : null}
    </section>
  );
}
/** An address someone else typed: a new tab, and nothing passed on. */
const Out = ({ href, children }) => (
  <a className={s.link} href={href} target="_blank" rel="noopener noreferrer nofollow ugc">
    {children}
  </a>
);

function Work({ w }) {
  return (
    <li>
      <h3 className={s.itemTitle}>{w.link ? <Out href={w.link}>{w.title}</Out> : w.title}</h3>
      <p className={s.muted}>
        {line(
          w.kind,
          w.completed && day(w.completed),
          w.version > 1 && `corrected, version ${w.version}`,
        )}
      </p>
      {w.summary ? <p className={s.prose}>{w.summary}</p> : null}
      <p className={s.muted}>Role: {w.roles.join(', ')}</p>
      {w.people.map((p) => (
        <p key={p.name + p.roles.join()} className={s.muted}>
          With {p.name}: {p.roles.join(', ')}
        </p>
      ))}
      {w.council ? (
        <p className={s.muted}>
          <i className={`bi bi-check-circle ${s.checked}`} aria-hidden="true" /> Publication
          approved by {w.council}
        </p>
      ) : null}
    </li>
  );
}

export function ProfessionalView({ page, as: Heading = 'h1' }) {
  const empty = !page.about && !page.work && !page.credentials && !page.experience;
  return (
    <div className={s.view}>
      <header className={s.who}>
        {page.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- a member's own picture, any host
          <img className={s.photo} src={page.photo} alt="" width={72} height={72} />
        ) : (
          <span className={`${s.photo} ${s.initials}`} aria-hidden="true">
            {page.name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div>
          <Heading className={s.name}>{page.name}</Heading>
          {page.headline ? <p className={s.headline}>{page.headline}</p> : null}
          {page.location ? <p className={s.muted}>{page.location}</p> : null}
        </div>
      </header>

      {empty ? <p className={s.muted}>Nothing has been added here yet.</p> : null}

      <div className={s.cols}>
        <div className={s.stack}>
          {page.about ? (
            <Part title="About">
              <p className={s.prose}>{page.about}</p>
            </Part>
          ) : null}
          {page.work ? (
            <Part title="Body of work">
              <ul className={s.list}>
                {page.work.map((w) => (
                  <Work key={w.title + w.published} w={w} />
                ))}
              </ul>
            </Part>
          ) : null}
          {page.experience ? (
            <Part title="Experience" note="As described by the member. Not checked by Ezana.">
              <ul className={s.list}>
                {page.experience.map((e) => (
                  <li key={e.role + e.at + e.from}>
                    <h3 className={s.itemTitle}>{e.role}</h3>
                    <p className={s.muted}>{line(e.at, years(e))}</p>
                    {e.note ? <p className={s.prose}>{e.note}</p> : null}
                  </li>
                ))}
              </ul>
            </Part>
          ) : null}
          {page.recommendations ? (
            <Part title="Recommendations">
              <ul className={s.list}>
                {page.recommendations.map((r) => (
                  <li key={r.author + r.written}>
                    <p className={s.quote}>{r.body}</p>
                    <p className={s.muted}>
                      {line(r.author, r.relationship, day(r.written))}
                      {r.role ? (
                        <>
                          {'. '}
                          <i
                            className={`bi bi-check-circle ${s.checked}`}
                            aria-hidden="true"
                          />{' '}
                          {r.role}, confirmed by the council&rsquo;s records
                        </>
                      ) : null}
                    </p>
                  </li>
                ))}
              </ul>
            </Part>
          ) : null}
        </div>
        <div className={s.stack}>
          {page.credentials ? (
            <Part title="Credentials">
              <ul className={s.list}>
                {page.credentials.map((c) => (
                  <li key={c.title + c.issuer + c.period}>
                    <h3 className={s.itemTitle}>{c.title}</h3>
                    <p className={s.muted}>{line(c.issuer, c.detail, c.period)}</p>
                    <p className={s.muted}>
                      <i className={`bi bi-check-circle ${s.checked}`} aria-hidden="true" />{' '}
                      {VERIFIED_BY[c.verifiedBy]}
                    </p>
                  </li>
                ))}
              </ul>
            </Part>
          ) : null}
          {page.education ? (
            <Part title="Education" note="As described by the member. Not checked by Ezana.">
              <ul className={s.list}>
                {page.education.map((e) => (
                  <li key={e.school + e.program}>
                    <h3 className={s.itemTitle}>{e.school}</h3>
                    <p className={s.muted}>{line(e.program, years(e))}</p>
                  </li>
                ))}
              </ul>
            </Part>
          ) : null}
          {page.interests ? (
            <Part title="Specializations">
              <ul className={s.tags}>
                {page.interests.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </Part>
          ) : null}
          {page.career ? (
            <Part title="Career interests">
              {page.career.availability ? (
                <p className={s.prose}>{page.career.availability}</p>
              ) : null}
              {page.career.fields.length ? (
                <p className={s.muted}>{page.career.fields.join(', ')}</p>
              ) : null}
              {page.career.regions.length ? (
                <p className={s.muted}>Where: {page.career.regions.join(', ')}</p>
              ) : null}
              {page.career.graduation ? (
                <p className={s.muted}>Graduates in {page.career.graduation}</p>
              ) : null}
            </Part>
          ) : null}
          {page.links ? (
            <Part title="Links">
              <ul className={s.list}>
                {page.links.map((l) => (
                  <li key={l.url}>
                    <Out href={l.url}>{l.label}</Out>
                  </li>
                ))}
              </ul>
            </Part>
          ) : null}
        </div>
      </div>
    </div>
  );
}
