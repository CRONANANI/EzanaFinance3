'use client';

/**
 * /admin/audit: the security log. For roles that hold audit.read; /api/admin/audit is the real
 * gate, picks the rows, and returns codes and ids only. Read only: nothing here changes an entry.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Select,
  SkeletonTable,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from '@/components/ds';
import { SecondStep, SecurityNav, adminFetch, when } from '@/components/admin/shared';

const EMPTY = {
  category: 'events',
  severity: '',
  outcome: '',
  context: '',
  from: '',
  to: '',
  actor: '',
  target: '',
  organization: '',
};
const EVENT = {
  admin_denied: 'Refused',
  admin_started: 'Started',
  admin_read: 'Viewed',
  admin_action: 'Done',
  admin_failed: 'Failed',
  app_context_denied: 'Version refused',
  account_locked: 'Account locked',
  account_unlocked: 'Account unlocked',
  org_access_changed: 'Council access changed',
  security_alert: 'Security alert sent',
  sonar_publication_failed: 'Research link failed',
  mfa_passed: 'Second step passed',
  mfa_failed: 'Second step failed',
  auth_rate_limit_hit: 'Too many sign-in tries',
  rate_limit_hit: 'Too many requests',
  global_rate_limit_hit: 'Too many requests',
};
const OUTCOME = { succeeded: 'Worked', failed: 'Failed', not_run: 'Not run', started: 'Started' };
const CONTEXT = { member: 'Personal', partner: 'Partner', org: 'Organization' };
const FACTS = {
  operation: 'Operation',
  capability: 'Permission needed',
  authorization: 'Allowed',
  outcome: 'Result',
  reason: 'Reason',
  status: 'Response',
  role: 'Role of the person',
  session_level: 'Sign-in strength',
  context: 'Version of Ezana',
  resource_type: 'What it acted on',
  resource_id: 'Its id',
  organization_id: 'Council',
  request_id: 'Request id',
};
const any = (label, values) => [{ value: '', label }, ...values];
const readable = (v) => String(v).replace(/[._]/g, ' ');

function Details({ row, onClose }) {
  const rest = Object.entries(row.details).filter(([k]) => !FACTS[k]);
  return (
    <Modal open onClose={onClose} title={EVENT[row.event_type] || readable(row.event_type)}>
      <dl className="sadm-facts">
        <dt>When</dt>
        <dd className="sadm-mono">{when(row.created_at)}</dd>
        <dt>Who</dt>
        <dd>
          {row.actor ||
            (row.details.service
              ? `Service: ${row.details.service}`
              : row.actor_id
                ? 'An account without a name'
                : 'Not signed in')}
          {row.actor_id && <span className="sadm-sub sadm-mono">{row.actor_id}</span>}
        </dd>
        {row.target_id && (
          <>
            <dt>On</dt>
            <dd>
              {row.target || 'Record'}
              <span className="sadm-sub sadm-mono">{row.target_id}</span>
            </dd>
          </>
        )}
        {Object.entries(FACTS)
          .filter(([k]) => row.details[k] !== undefined)
          .map(([k, label]) => (
            <div key={k} style={{ display: 'contents' }}>
              <dt>{label}</dt>
              <dd>
                {k === 'context'
                  ? CONTEXT[row.details[k]] || row.details[k]
                  : k === 'outcome'
                    ? OUTCOME[row.details[k]] || row.details[k]
                    : String(row.details[k])}
              </dd>
            </div>
          ))}
        {row.endpoint && (
          <>
            <dt>Address</dt>
            <dd>{row.endpoint}</dd>
          </>
        )}
        {rest.map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}>
            <dt>{readable(k)}</dt>
            <dd>{String(v)}</dd>
          </div>
        ))}
      </dl>
      {row.unfinished && (
        <p className="sadm-note">
          This started, and no result was recorded. It may have worked: check what it acted on, and
          the server log for the request id above.
        </p>
      )}
    </Modal>
  );
}

export default function SecurityLogPage() {
  const [filters, setFilters] = useState(EMPTY);
  const [state, setState] = useState({ status: 'loading', rows: [], next: null });
  const [options, setOptions] = useState(null);
  const [open, setOpen] = useState(null);
  const [more, setMore] = useState(false);
  const turn = useRef(0);

  const load = useCallback(
    async (before) => {
      turn.current += 1;
      const mine = turn.current;
      if (before) setMore(true);
      else setState((s) => ({ ...s, status: 'loading' }));
      const q = new URLSearchParams(
        Object.entries({ ...filters, before: before || '' }).filter(([, v]) => v),
      );
      const r = await adminFetch(`/api/admin/audit?${q}`);
      if (mine !== turn.current) return; /* a newer filter answered first */
      setMore(false);
      if (r.ok) {
        setOptions(r.json.options);
        setState((s) => ({
          status: 'ready',
          rows: before ? [...s.rows, ...r.json.rows] : r.json.rows,
          next: r.json.next,
        }));
      } else if (r.status === 401 || r.status === 403)
        setState({ status: 'closed', code: r.code, rows: [], next: null });
      else setState({ status: 'error', error: r.json.error, rows: [], next: null });
    },
    [filters],
  );
  useEffect(() => {
    const t = setTimeout(() => load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));
  const changed = JSON.stringify(filters) !== JSON.stringify(EMPTY);

  return (
    <main id="main-content" className="sadm">
      <SecurityNav />
      <PageHeader
        title="Security log"
        lead="What administrators did, what was refused and who could sign in. Entries cannot be edited. Opening this page is recorded too."
      />
      {state.status === 'closed' ? (
        /^mfa_/.test(state.code || '') ? (
          <SecondStep code={state.code} onPassed={() => load()} />
        ) : (
          <EmptyState
            icon="bi-shield-lock"
            title="Not available"
            description="Your role does not include the security log."
          />
        )
      ) : (
        <>
          <form className="sadm-filters" aria-label="Filters" onSubmit={(e) => e.preventDefault()}>
            <Select
              id="sadm-category"
              label="Events"
              value={filters.category}
              options={options?.categories || [{ value: 'events', label: 'All events' }]}
              onChange={set('category')}
            />
            <Select
              id="sadm-outcome"
              label="Result"
              value={filters.outcome}
              options={any(
                'Any',
                Object.entries(OUTCOME).map(([value, label]) => ({ value, label })),
              )}
              onChange={set('outcome')}
            />
            <Select
              id="sadm-severity"
              label="Severity"
              value={filters.severity}
              options={any('Any', [
                { value: 'info', label: 'Info' },
                { value: 'warning', label: 'Warning' },
                { value: 'critical', label: 'Critical' },
              ])}
              onChange={set('severity')}
            />
            <Select
              id="sadm-context"
              label="Version"
              value={filters.context}
              options={any(
                'Any',
                Object.entries(CONTEXT).map(([value, label]) => ({ value, label })),
              )}
              onChange={set('context')}
            />
            <Input
              id="sadm-from"
              type="date"
              label="From"
              value={filters.from}
              onChange={set('from')}
            />
            <Input id="sadm-to" type="date" label="To" value={filters.to} onChange={set('to')} />
            <Input
              id="sadm-actor"
              label="Person (id)"
              value={filters.actor}
              onChange={set('actor')}
            />
            <Input
              id="sadm-target"
              label="Acted on (id)"
              value={filters.target}
              onChange={set('target')}
            />
            <Input
              id="sadm-org"
              label="Council (id)"
              value={filters.organization}
              onChange={set('organization')}
            />
            {changed && (
              <Button variant="ghost" onClick={() => setFilters(EMPTY)}>
                Clear filters
              </Button>
            )}
          </form>

          {state.status === 'loading' && <SkeletonTable rows={8} />}
          {state.status === 'error' && (
            <ErrorState
              title="Could not load the log"
              description={state.error || 'Try again in a moment.'}
              action={<Button onClick={() => load()}>Try again</Button>}
            />
          )}
          {state.status === 'ready' && state.rows.length === 0 && (
            <EmptyState
              icon="bi-journal-check"
              title="Nothing here"
              description={changed ? 'No entry matches these filters.' : 'No events recorded yet.'}
            />
          )}
          {state.status === 'ready' && state.rows.length > 0 && (
            <div className="sadm-scroll" role="region" aria-label="Security log" tabIndex={0}>
              <Table>
                <THead>
                  <TR>
                    <TH>When</TH>
                    <TH>Event</TH>
                    <TH>Operation</TH>
                    <TH>Who</TH>
                    <TH>On</TH>
                    <TH>Result</TH>
                  </TR>
                </THead>
                <TBody>
                  {state.rows.map((r) => (
                    <TR key={r.id}>
                      <TD className="sadm-mono">{when(r.created_at)}</TD>
                      <TD>
                        <button type="button" className="sadm-rowbtn" onClick={() => setOpen(r)}>
                          {EVENT[r.event_type] || readable(r.event_type)}
                        </button>
                      </TD>
                      <TD>{readable(r.details.operation || r.endpoint || '')}</TD>
                      <TD>
                        {r.actor || r.details.service || (r.actor_id ? 'Account' : 'Not signed in')}
                      </TD>
                      <TD>
                        {r.target ||
                          (r.target_id ? readable(r.details.resource_type || 'Record') : '')}
                      </TD>
                      <TD>
                        {r.unfinished ? (
                          <Badge tone="warning">No result recorded</Badge>
                        ) : (
                          <Badge
                            tone={
                              { failed: 'negative', not_run: 'warning' }[r.details.outcome] ||
                              'neutral'
                            }
                          >
                            {OUTCOME[r.details.outcome] || 'Recorded'}
                          </Badge>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          )}
          {state.next && state.status === 'ready' && (
            <Button
              variant="secondary"
              className="sadm-more"
              loading={more}
              onClick={() => load(state.next)}
            >
              Show older
            </Button>
          )}
        </>
      )}
      {open && <Details row={open} onClose={() => setOpen(null)} />}
    </main>
  );
}
