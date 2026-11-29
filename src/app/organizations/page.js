import Link from 'next/link';
import { BRAND_COPY } from '@/lib/brand';
import './organizations.css';

/* Public Organizations overview (Nov 29, 2026), the destination of the
   "Organizations" item in the public header. It describes only what the
   organizational version already ships (Team Hub, roles, pitches, the
   organization portfolio, fund analytics, competitions) and routes to the
   existing flows: the enterprise contact used on /pricing, the organizational
   sign-in, and the partner application. It never opens the Team Hub itself,
   which stays behind sign-in and membership. */

export const metadata = {
  title: 'Organizations | Ezana Finance',
  description:
    'Ezana for university investment councils, student-managed investment funds and research teams: a shared Team Hub, roles and permissions, a pitch pipeline, an organization portfolio and fund analytics.',
  alternates: { canonical: '/organizations' },
};

const CONTACT_HREF = 'mailto:enterprise@ezana.world?subject=Bring%20Ezana%20to%20our%20council';

const CAPABILITIES = [
  {
    icon: 'bi-building',
    title: 'Team Hub',
    text: 'One home for the council, with meetings, tasks and assignment due dates on a shared calendar.',
  },
  {
    icon: 'bi-shield-check',
    title: 'Roles and permissions',
    text: 'Executives, analysts and members each see and do what their role allows, enforced on the server.',
  },
  {
    icon: 'bi-easel',
    title: 'Pitch pipeline and shared research',
    text: 'Draft, review and archive stock pitches, with the research behind them kept in one place.',
  },
  {
    icon: 'bi-briefcase',
    title: 'Organization portfolio',
    text: 'One book of positions for the fund, with council trading workflows and flags routed through your org chart.',
  },
  {
    icon: 'bi-bar-chart-line',
    title: 'Fund analytics',
    text: 'Performance and holdings for the fund, read from the same positions every surface uses.',
  },
  {
    icon: 'bi-trophy',
    title: 'Competitions',
    text: 'Run pitch competitions and follow standings across councils.',
  },
];

const AUDIENCES = [
  'University investment councils',
  'Student-managed investment funds',
  'Investment research organizations',
  'Collaborative portfolio management teams',
];

const STEPS = [
  ['Talk to us', 'Tell us about your council, its size and how it runs the fund.'],
  ['Scope and price', 'Plans are scoped and priced with each organization.'],
  ['Invite your members', 'Executives send invite links and set each member’s role.'],
  ['Run the fund together', 'Research, pitch and manage the portfolio in one workspace.'],
];

export default function OrganizationsPage() {
  return (
    <main className="orgs-page">
      <section className="orgs-intro" aria-labelledby="orgs-title">
        <p className="orgs-eyebrow">Ezana Organizations</p>
        <h1 id="orgs-title" className="orgs-title">
          Research, pitch and manage a fund together
        </h1>
        <p className="orgs-lede">{BRAND_COPY.organizations.about}</p>
        <div className="orgs-actions">
          <a href={CONTACT_HREF} className="orgs-btn">
            Bring Ezana to your council
            <i className="bi bi-arrow-right" aria-hidden="true" />
          </a>
          <Link href="/auth/org-login" className="orgs-textlink">
            Organization login
          </Link>
        </div>
      </section>

      <section className="orgs-section" aria-labelledby="orgs-caps">
        <h2 id="orgs-caps" className="orgs-h2">
          What your organization gets
        </h2>
        <ul className="orgs-grid">
          {CAPABILITIES.map((c) => (
            <li key={c.title} className="orgs-cap">
              <span className="orgs-cap-icon" aria-hidden="true">
                <i className={`bi ${c.icon}`} />
              </span>
              <h3 className="orgs-cap-title">{c.title}</h3>
              <p className="orgs-cap-text">{c.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="orgs-section orgs-split" aria-labelledby="orgs-who">
        <div>
          <h2 id="orgs-who" className="orgs-h2">
            Built for
          </h2>
          <ul className="orgs-list">
            {AUDIENCES.map((a) => (
              <li key={a}>
                <i className="bi bi-check-lg" aria-hidden="true" />
                {a}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="orgs-h2">How it works</h2>
          <ol className="orgs-steps">
            {STEPS.map(([title, text], i) => (
              <li key={title}>
                <span className="orgs-step-n" aria-hidden="true">
                  {i + 1}
                </span>
                <span>
                  <strong>{title}</strong>
                  <span className="orgs-step-text">{text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="orgs-section orgs-cta" aria-labelledby="orgs-cta-title">
        <div>
          <h2 id="orgs-cta-title" className="orgs-h2">
            Bring Ezana to your council
          </h2>
          <p className="orgs-cta-text">
            Email us and we will set up your organization. The Ezana API is billed separately.
          </p>
        </div>
        <a href={CONTACT_HREF} className="orgs-btn">
          Contact us
          <i className="bi bi-arrow-right" aria-hidden="true" />
        </a>
      </section>

      <section className="orgs-section orgs-cta" aria-labelledby="orgs-partner-title">
        <div>
          <h2 id="orgs-partner-title" className="orgs-h2">
            Creator or money manager?
          </h2>
          <p className="orgs-cta-text">
            Partners earn through courses, referrals, copy trading and Ezana Echo.
          </p>
        </div>
        <Link href="/auth/partner/apply" className="orgs-btn orgs-btn--quiet">
          Become a Partner
          <i className="bi bi-arrow-right" aria-hidden="true" />
        </Link>
      </section>
    </main>
  );
}
