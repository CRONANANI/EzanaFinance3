'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActionButton,
  Alert,
  EmptyState,
  Input,
  SkeletonTable,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ds';
import { Pager, Segmented } from '@/components/dashboard/kit';
import { api, money, pct, STATUS_LABEL, tone, when } from './client';
import { PriceNotice } from './PriceNotice';
import { Status } from './ui';

const PAGE = 50;

/** A page to keep or print: this participant's own final result, from the published standings. */
function saveRecord(game, me, ranked) {
  const esc = (s) =>
    String(s).replace(
      /[&<>"]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
    );
  const rows = [
    [
      'Result',
      me.rank ? `Rank ${me.rank}${me.tied ? ' (shared)' : ''} of ${ranked}` : 'Took part, unranked',
    ],
    ['Total return on starting cash', pct(me.returnPct)],
    ['Final portfolio value', `${money(me.equity)} (virtual)`],
    ['Trades', me.trades],
    [
      'Trading period',
      `${when(game.tradingStartsAt, false)} to ${when(game.tradingEndsAt, false)}`,
    ],
    ['Host', game.host?.name],
  ];
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(game.name)}: participation record</title><style>body{font-family:system-ui,sans-serif;max-width:640px;margin:64px auto;padding:0 24px;color:#111}h1{font-size:26px;margin:4px 0 24px}dl{display:grid;grid-template-columns:auto 1fr;gap:10px 24px}dt{color:#555}dd{margin:0}p{color:#555;line-height:1.5}</style></head><body><p>Record of participation</p><h1>${esc(game.name)}</h1><p><strong>${esc(me.displayName)}</strong> took part in this investment competition on Ezana.</p><dl>${rows
    .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`)
    .join(
      '',
    )}</dl><p>A simulated competition with virtual cash. This records participation and the published result. It is not a professional qualification, and past results say nothing about future returns.</p></body></html>`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  a.download = `${game.slug}-record.html`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/**
 * Standings of a competition. `rows` may be passed in (a demo); otherwise they load from the API.
 * `record` (the competition) offers a participant their own record once results are final.
 */
export function Leaderboard({ gameId, rows: given, kind: givenKind, tieRules, record }) {
  const [state, setState] = useState(
    given ? { rows: given, kind: givenKind || 'provisional' } : null,
  );
  const [error, setError] = useState(null);
  const [q, setQ] = useState('');
  const [show, setShow] = useState('all');
  const [page, setPage] = useState(0);

  const load = useCallback(async () => {
    if (given || !gameId) return;
    const r = await api(`/api/retail-competitions/${gameId}/leaderboard`);
    if (!r.ok) setError(r.data.error || 'The standings could not be loaded.');
    else {
      setError(null);
      setState(r.data);
    }
  }, [gameId, given]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => setPage(0), [q, show]);

  const all = useMemo(() => [...(state?.rows || []), ...(state?.outside || [])], [state]);
  /* From the second day on, when there is a close to compare with. */
  const moves = state?.kind === 'provisional' && all.some((r) => r.movement != null);
  if (error)
    return (
      <div className="hc-stack">
        <Alert tone="error">{error}</Alert>
        <div>
          <ActionButton icon="bi-arrow-clockwise" onClick={load}>
            Try again
          </ActionButton>
        </div>
      </div>
    );
  if (!state) return <SkeletonTable rows={6} />;
  if (!all.length)
    return (
      <EmptyState
        icon="bi-trophy"
        title="Nobody is in yet"
        description="The ranking appears once participants join and trading starts."
      />
    );

  const me = state.rows.find((r) => r.me);
  const ranked = state.rows.filter((r) => r.rank).length;
  const word = q.trim().toLowerCase();
  const test = { all: () => true, ranked: (r) => r.rank, unranked: (r) => !r.rank };
  const rows = all.filter(
    (r) => test[show](r) && (!word || r.displayName.toLowerCase().includes(word)),
  );
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE);
  const before = state.kind === 'before';
  const unranked = all.length - ranked;
  const line = before
    ? 'The ranking starts with competitive trading.'
    : state.kind === 'final'
      ? `Final standings${state.asOf ? `, at the market close on ${when(`${state.asOf}T20:00:00Z`, false)}` : ''}.`
      : `Live standings${state.pricedAt ? `, worked out ${when(state.pricedAt)}` : ''}. They can change until the results are final.`;

  return (
    <div className="hc-stack">
      <p className="hc-muted">{line} Ranked by total return on starting cash.</p>
      <PriceNotice unpriced={state.unpriced} delayed={state.delayed} audience="standings" />
      {me && !before ? (
        <div className="hc-mine">
          <span>
            <strong>
              {me.rank
                ? `You are ${state.kind === 'final' ? '' : 'currently '}ranked ${me.rank} of ${ranked}`
                : 'You are not ranked yet'}
            </strong>{' '}
            <span className={tone(me.returnPct)}>{pct(me.returnPct)}</span>
          </span>
          {state.kind === 'final' && record ? (
            <ActionButton
              size="sm"
              icon="bi-download"
              onClick={() => saveRecord(record, me, ranked)}
            >
              Save my record
            </ActionButton>
          ) : null}
        </div>
      ) : null}
      {all.length > 10 || word || show !== 'all' ? (
        <div className="hc-toolbar">
          <Input
            type="search"
            aria-label="Search the standings"
            placeholder="Search participants"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {!before && unranked ? (
            <Segmented
              words
              label="Show"
              value={show}
              onChange={setShow}
              options={[
                { value: 'all', label: 'Everyone' },
                { value: 'ranked', label: `Ranked (${ranked})` },
                { value: 'unranked', label: `Unranked (${unranked})` },
              ]}
            />
          ) : null}
        </div>
      ) : null}
      {shown.length ? (
        <div className="hc-table-wrap">
          <Table variant="finance" className="hc-board">
            <THead>
              <TR>
                <TH>{before ? '' : 'Rank'}</TH>
                <TH>Participant</TH>
                {before ? null : (
                  <>
                    <TH numeric>Return</TH>
                    <TH numeric>Portfolio value</TH>
                    <TH numeric className="hc-wide-only">
                      Trades
                    </TH>
                    <TH numeric className="hc-wide-only">
                      Largest fall
                    </TH>
                    {moves ? (
                      <TH numeric className="hc-wide-only">
                        Since last close
                      </TH>
                    ) : null}
                  </>
                )}
              </TR>
            </THead>
            <TBody>
              {shown.map((r) => (
                <TR key={r.participantId} className={r.me ? 'hc-me' : undefined}>
                  <TD>
                    {r.rank ? (
                      <strong className="hc-rank">
                        {r.rank}
                        {r.tied ? <span className="hc-muted"> tied</span> : null}
                      </strong>
                    ) : before ? (
                      ''
                    ) : (
                      <span className="hc-muted">{r.status ? '' : 'Unranked'}</span>
                    )}
                  </TD>
                  <TD>
                    {r.displayName}
                    {r.me ? <span className="hc-muted"> (you)</span> : null}
                    {r.status ? (
                      <div>
                        <Status state={r.status}>{STATUS_LABEL[r.status]}</Status>
                      </div>
                    ) : null}
                    {!r.status && r.eligible === false ? (
                      <div className="hc-muted">Too few trades to be ranked</div>
                    ) : null}
                    {r.priceNote ? <div className="hc-muted">Waiting for a price</div> : null}
                  </TD>
                  {before ? null : (
                    <>
                      <TD numeric className={tone(r.returnPct)}>
                        {pct(r.returnPct)}
                      </TD>
                      <TD numeric>{money(r.equity)}</TD>
                      <TD numeric className="hc-wide-only">
                        {r.trades ?? ''}
                      </TD>
                      <TD numeric className="hc-wide-only">
                        {r.maxDrawdown == null
                          ? ''
                          : `${(Number(r.maxDrawdown) * 100).toFixed(2)}%`}
                      </TD>
                      {moves ? (
                        <TD numeric className={`hc-wide-only ${tone(r.movement)}`}>
                          {r.movement == null
                            ? ''
                            : r.movement === 0
                              ? 'Same'
                              : r.movement > 0
                                ? `Up ${r.movement}`
                                : `Down ${-r.movement}`}
                        </TD>
                      ) : null}
                    </>
                  )}
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      ) : (
        <EmptyState icon="bi-search" title="Nobody matches" />
      )}
      <Pager
        page={page}
        count={Math.ceil(rows.length / PAGE)}
        onPage={setPage}
        label="Standings pages"
      />
      {tieRules?.length && !before ? (
        <p className="hc-muted">
          When two returns are equal:{' '}
          {tieRules
            .slice(1)
            .map((l) => l.charAt(0).toLowerCase() + l.slice(1))
            .join('; then ')}
          .
        </p>
      ) : null}
    </div>
  );
}
