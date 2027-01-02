'use client';

/**
 * A demonstration for one prospect (/demo). The pass says which scenes to draw; the scenes are
 * invented data in the page (lib/demo/scenes.js). No button here calls anything.
 */
import { useEffect, useRef, useState } from 'react';
import { SummaryMetric, SummaryMetrics } from '@/components/ds/SummaryMetric';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ds';
import { Segmented } from '@/components/dashboard/kit';
import { CouncilProfile } from '@/components/councils/CouncilProfile';
import { EzanaCard } from '@/components/professional/EzanaCard';
import { ProfessionalView } from '@/components/professional/ProfessionalView';
import {
  CANDIDATES,
  DEMO_LABEL,
  PITCHES,
  PLAYERS,
  SCENES,
  demoCard,
  demoCouncil,
  demoPage,
} from '@/lib/demo/scenes';
import p from '@/components/professional/professional.module.css';
import s from '@/components/councils/councils.module.css';

const Rows = ({ head, rows, label }) => (
  <Table variant="finance" aria-label={label}>
    <THead>
      <TR>
        {head.map((h) => (
          <TH key={h} numeric={h === 'Return'}>
            {h}
          </TH>
        ))}
      </TR>
    </THead>
    <TBody>
      {rows.map((r) => (
        <TR key={r.join()}>
          {r.map((c, i) => (
            <TD key={head[i]} numeric={head[i] === 'Return'}>
              {head[i] === 'Return' ? `+${c.toFixed(1)}%` : c}
            </TD>
          ))}
        </TR>
      ))}
    </TBody>
  </Table>
);

const DRAW = {
  council: () => (
    <div className={p.view}>
      <section>
        <h2 className={p.title}>This week in the council’s workspace</h2>
        <SummaryMetrics label="Council figures">
          <SummaryMetric label="Fund value" context="14 holdings">
            $412,300.00
          </SummaryMetric>
          <SummaryMetric label="Excess return" tone="pos" context="Against the index, 2026">
            +1.8 pp
          </SummaryMetric>
          <SummaryMetric label="Open assignments" context="3 due this week">
            11 of 26
          </SummaryMetric>
          <SummaryMetric label="Policy breaches" context="Nothing over its limit">
            0
          </SummaryMetric>
        </SummaryMetrics>
      </section>
      <section>
        <h2 className={p.title}>Pitch pipeline</h2>
        <Rows label="Pitches" head={['Company', 'Sector', 'Analyst', 'Stage']} rows={PITCHES} />
      </section>
      <section>
        <h2 className={p.title}>What everyone else sees</h2>
        <p className={p.muted}>
          The council decides what its public page says. Nothing above is on it.
        </p>
      </section>
      <CouncilProfile view={demoCouncil()} as="h3" />
    </div>
  ),
  host: () => (
    <div className={p.view}>
      <section>
        <h2 className={p.title}>Demo Autumn Investment Game</h2>
        <SummaryMetrics label="Competition figures">
          <SummaryMetric label="Players" context="2 waiting for you">
            48
          </SummaryMetric>
          <SummaryMetric label="Starting cash" context="Virtual">
            $100,000.00
          </SummaryMetric>
          <SummaryMetric label="Trading ends">Nov 27</SummaryMetric>
        </SummaryMetrics>
        <p className={p.note} style={{ marginTop: 16 }}>
          The host sets the rules and dates, approves players, posts announcements and publishes the
          final standings. Hosting never shows who is looking for work.
        </p>
      </section>
      <section>
        <h2 className={p.title}>Standings</h2>
        <Rows label="Standings" head={['Rank', 'Player', 'Return']} rows={PLAYERS} />
      </section>
    </div>
  ),
  player: () => (
    <div className={p.view}>
      <section>
        <h2 className={p.title}>Maya’s competition</h2>
        <SummaryMetrics label="Player figures">
          <SummaryMetric label="Portfolio" context="Virtual cash">
            $109,700.00
          </SummaryMetric>
          <SummaryMetric label="Return" tone="pos">
            +9.7%
          </SummaryMetric>
          <SummaryMetric label="Place">3 of 48</SummaryMetric>
        </SummaryMetrics>
      </section>
      <section>
        <h2 className={p.title}>Meet employers, if you want to</h2>
        <p className={p.note}>
          A player chooses whether employers let into the event may see them. It is off at first,
          changes nothing about the game and can be taken back at any time.
        </p>
      </section>
      <section>
        <h2 className={p.title}>Standings</h2>
        <Rows label="Standings" head={['Rank', 'Player', 'Return']} rows={PLAYERS} />
      </section>
    </div>
  ),
  card: () => (
    <div className={p.view}>
      <section>
        <h2 className={p.title}>The Ezana Card</h2>
        <EzanaCard card={demoCard()} />
        <p className={p.muted} style={{ marginTop: 12 }}>
          A real card carries a QR code. Its owner chooses what is on it and can turn it off.
        </p>
      </section>
      <ProfessionalView page={demoPage()} as="h2" />
    </div>
  ),
  employer: () => (
    <div className={p.view}>
      <section>
        <h2 className={p.title}>People who said yes to employers</h2>
        <p className={p.note}>
          Only employers Ezana has approved get this. People choose to be found, results are
          alphabetical, and nobody is scored.
        </p>
      </section>
      <ul className={p.list}>
        {CANDIDATES.map(([name, line, more]) => (
          <li key={name}>
            <h3 className={p.itemTitle}>{name}</h3>
            <p className={p.prose}>{line}</p>
            <p className={p.muted}>{more}</p>
          </li>
        ))}
      </ul>
      <ProfessionalView page={demoPage()} as="h2" />
    </div>
  ),
};

export function Demonstration() {
  const [state, setState] = useState({ status: 'loading' });
  const [scene, setScene] = useState(null);
  const key = useRef(null);
  useEffect(() => {
    key.current ||= new URLSearchParams(window.location.hash.slice(1)).get('k');
    window.history.replaceState(null, '', window.location.pathname);
    let alive = true;
    fetch('/api/councils/demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: key.current || '' }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then(
        (d) =>
          alive && setState(d?.scenes ? { status: 'open', scenes: d.scenes } : { status: 'ended' }),
      );
    return () => {
      alive = false;
    };
  }, []);
  if (state.status === 'loading')
    return (
      <p className={p.muted} role="status">
        Opening the demonstration
      </p>
    );
  if (state.status === 'ended')
    return (
      <div className={p.closed}>
        <h1 className={p.name}>This demonstration is not open</h1>
        <p className={p.note}>
          The link may have ended. Ask Ezana for a new one, and open it from the message it came in.
        </p>
      </div>
    );
  const list = SCENES.filter((x) => state.scenes.includes(x.value));
  const at = scene || list[0].value;
  const Scene = DRAW[at];
  return (
    <>
      <h1 className={p.name}>Ezana, a demonstration</h1>
      <p className={s.sample} role="note">
        {DEMO_LABEL}
      </p>
      <div style={{ marginBottom: 32 }}>
        <Segmented
          tabs="demo"
          words
          large
          label="Scenes"
          options={list}
          value={at}
          onChange={setScene}
        />
      </div>
      <div id={`demo-panel-${at}`} role="tabpanel" aria-labelledby={`demo-tab-${at}`}>
        <Scene />
      </div>
    </>
  );
}
