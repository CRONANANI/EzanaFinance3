import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import AuthShell from '@/components/auth/AuthShell';
import { getAdminClient, getUserClient } from '@/lib/supabase';
import { sessionIdFromAccessToken } from '@/lib/auth/session-signing';
import { safeInternalPath } from '@/lib/sanitize';
import {
  CONTEXT_COOKIE,
  CONTEXT_META,
  CONTEXTS,
  DEFAULT_CONTEXT,
  homeFor,
  isContext,
  landingFor,
  switchHref,
} from '@/lib/app-context/core';
import { readContext } from '@/lib/app-context/token';
import { environmentsFor } from '@/lib/app-context/server';
import SwitchChoices from './SwitchChoices';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Switch | Ezana Finance', robots: { index: false } };

/**
 * /auth/switch?to=<environment>&next=<path>
 *
 * Shown when a link opens another environment's page, and when an account with several
 * organizations has to say which. It lists only what the account may open, checked here;
 * choosing posts to /api/app-context, which checks again.
 */
export default async function SwitchPage(props) {
  const searchParams = await props.searchParams;
  const next = safeInternalPath(searchParams?.next, '');
  const to = isContext(searchParams?.to) ? searchParams.to : null;
  const supabase = getUserClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/auth/login${next ? `?redirect=${encodeURIComponent(next)}` : ''}`);
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (
    process.env.MFA_ENFORCED !== 'false' &&
    data?.nextLevel === 'aal2' &&
    data.currentLevel !== 'aal2'
  )
    redirect(`/auth/mfa?redirect=${encodeURIComponent(switchHref(to || DEFAULT_CONTEXT, next))}`);

  const { allowed, organizations } = await environmentsFor(getAdminClient(), user);
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const current =
    (await readContext((await cookies()).get(CONTEXT_COOKIE)?.value, {
      userId: user.id,
      sessionId: sessionIdFromAccessToken(session?.access_token),
    })) || DEFAULT_CONTEXT;

  const target = to ? CONTEXT_META[to] : null;
  const choices = CONTEXTS.filter((c) => allowed[c] && (!to || c === to)).flatMap((c) =>
    c === 'org'
      ? organizations.map((o) => ({
          context: c,
          organizationId: o.id,
          icon: CONTEXT_META.org.icon,
          title: o.name,
          text: CONTEXT_META.org.label,
          href: landingFor(c, next),
        }))
      : [
          {
            context: c,
            icon: CONTEXT_META[c].icon,
            title: CONTEXT_META[c].label,
            text: c === current ? 'You are using this now' : `Open ${CONTEXT_META[c].label}`,
            href: landingFor(c, next),
          },
        ],
  );

  return (
    <AuthShell tone={to === 'partner' ? 'partner' : to === 'org' ? 'org' : 'user'}>
      <div className="as-panel as-panel--wide">
        <h1 className="as-title">
          {!target ? 'Choose where to go' : choices.length ? `Open ${target.label}?` : 'No access'}
        </h1>
        <p className="as-sub">
          {!target
            ? 'Your account can open these versions of Ezana.'
            : choices.length
              ? `This page is part of ${target.label}. You are using ${CONTEXT_META[current].label}.`
              : `This account cannot open ${target.label}.`}
        </p>
        <SwitchChoices choices={choices} />
        <div className="as-foot">
          <p>
            <Link href={homeFor(current)} prefetch={false} className="as-link">
              Stay in {CONTEXT_META[current].label}
            </Link>
          </p>
        </div>
      </div>
    </AuthShell>
  );
}
