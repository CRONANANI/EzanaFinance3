'use client';

/**
 * Right after publishing: from making a competition to filling it. The private link is here because
 * this is the only moment it can be shown. Opened again later, the page offers a new one.
 */
import { useEffect, useState } from 'react';
import { ActionButton, SkeletonText } from '@/components/ds';
import { zonedLabel } from '@/lib/competitions/retail/timezone';
import { api } from './client';
import { LinkPanel, Notice, Section, Status } from './ui';

const BASE = '/partner-dashboard/competitions';

function information(g, url) {
  const at = (v) => zonedLabel(v, g.time_zone);
  return [
    g.name,
    '',
    g.description || null,
    g.description ? '' : null,
    `Registration: ${g.registration_starts_at ? at(g.registration_starts_at) : 'open now'} to ${at(g.registration_ends_at || g.trading_ends_at)}`,
    `Trading: ${at(g.trading_starts_at)} to ${at(g.trading_ends_at)}`,
    `Competition page: ${url}`,
    '',
    'Rules',
    ...(g.rule_lines || []).map((l) => `- ${l}`),
    '',
    'Everyone trades with virtual cash. No real money is involved.',
  ]
    .filter((l) => l !== null)
    .join('\r\n');
}

export function Published({ game: given, gameId, inviteUrl: first = null }) {
  const [game, setGame] = useState(given || null);
  const [invite, setInvite] = useState(first);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const id = given?.id || gameId;

  useEffect(() => {
    if (given) return;
    api(`/api/retail-competitions/${id}`).then((r) =>
      r.ok ? setGame(r.data.game) : setMsg({ text: r.data.error }),
    );
  }, [given, id]);

  if (!game) return msg ? <Notice msg={msg} /> : <SkeletonText lines={6} />;
  const url = `${typeof window === 'undefined' ? '' : window.location.origin}/c/${game.slug}`;
  const at = (v) => zonedLabel(v, game.time_zone);

  async function newLink() {
    setBusy(true);
    const r = await api(`/api/retail-competitions/${id}/host/invites`, {
      method: 'POST',
      body: { label: 'Invitation link', autoApprove: true },
    });
    setBusy(false);
    if (r.ok) setInvite(r.data.url);
    else setMsg({ text: r.data.error });
  }
  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([information(game, url)], { type: 'text/plain;charset=utf-8' }),
    );
    a.download = `${game.slug}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return (
    <div className="hc-published">
      <div className="hc-published-head">
        <i className="bi bi-check-circle" aria-hidden="true" />
        <h1 className="hc-page-title">Your competition is ready</h1>
        <p className="hc-body">
          <strong>{game.name}</strong> is published. Now bring people in.
        </p>
        <div className="hc-actions hc-actions--center">
          <ActionButton
            variant="primary"
            icon="bi-person-plus"
            href={`${BASE}/${id}?tab=invitations`}
          >
            Invite participants
          </ActionButton>
          <ActionButton icon="bi-sliders" href={`${BASE}/${id}`}>
            Manage competition
          </ActionButton>
        </div>
      </div>
      <Notice msg={msg} />
      {game.join_mode === 'invite' ? (
        <Section id="pb-private" title="Private invitation link">
          {invite ? (
            <LinkPanel url={invite} title={`Invitation to ${game.name}`} secret />
          ) : (
            <div className="hc-stack">
              <p className="hc-body">
                A private link is shown only once. Make a new one to share; links you made before
                keep working.
              </p>
              <div>
                <ActionButton
                  variant="primary"
                  icon="bi-link-45deg"
                  loading={busy}
                  onClick={newLink}
                >
                  Create invitation link
                </ActionButton>
              </div>
            </div>
          )}
        </Section>
      ) : null}
      <Section id="pb-page" title="Competition page">
        <LinkPanel
          url={url}
          title={game.name}
          note={
            game.join_mode === 'invite'
              ? 'This address alone lets nobody in. People need an invitation from you.'
              : game.join_mode === 'password'
                ? 'Share the password along with it.'
                : 'Post it wherever your participants are.'
          }
        />
      </Section>
      <Section id="pb-facts" title="At a glance">
        <dl className="hc-facts">
          <div>
            <dt>Status</dt>
            <dd>
              <Status state={game.phase}>{game.phase_label}</Status>
            </dd>
          </div>
          <div>
            <dt>Registration</dt>
            <dd>
              {game.registration_starts_at ? at(game.registration_starts_at) : 'Open now'}
              <span>to {at(game.registration_ends_at || game.trading_ends_at)}</span>
            </dd>
          </div>
          <div>
            <dt>Trading</dt>
            <dd>
              {at(game.trading_starts_at)}
              <span>to {at(game.trading_ends_at)}</span>
            </dd>
          </div>
          <div>
            <dt>Participants</dt>
            <dd>
              {game.players ?? 0}
              {game.capacity ? <span>of {game.capacity} places</span> : null}
            </dd>
          </div>
        </dl>
        <div className="hc-actions">
          <ActionButton icon="bi-eye" href={`/c/${game.slug}`} target="_blank">
            Preview participant page
          </ActionButton>
          <ActionButton icon="bi-download" onClick={download}>
            Download competition information
          </ActionButton>
          <ActionButton href={BASE}>All competitions</ActionButton>
        </div>
      </Section>
    </div>
  );
}
