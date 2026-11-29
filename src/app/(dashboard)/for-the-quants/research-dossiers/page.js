import { getUserClient } from '@/lib/supabase';
import { getCurrentOrgMember } from '@/lib/org-trading-server';
import { QuantDossiersPage } from '@/components/quants/dossiers/QuantDossiersPage';

export const dynamic = 'force-dynamic';

/**
 * /for-the-quants/research-dossiers: Quant Lab's research dossier library.
 * The Quant Lab shell (layout.js) carries the plan notice; the API checks
 * the quant-lab entitlement on every request. The server only tells the page
 * whether the user has an active organization (to offer org ownership and
 * the org sections); it passes no data.
 *
 *   ?dossier=<id>                     open one dossier
 *   ?new=1&strategy=<id>              create, prefilled from a strategy
 *   ?attach=backtest_run&ref=<runId>  add a saved result to a dossier
 */
export default async function QuantResearchDossiersRoute({ searchParams }) {
  const params = (await searchParams) || {};
  const one = (k) => (Array.isArray(params[k]) ? params[k][0] : params[k]) || null;
  const uuid = (v) => (/^[0-9a-f-]{36}$/i.test(String(v || '')) ? String(v) : null);
  const member = await getCurrentOrgMember(getUserClient()).catch(() => null);
  const attachKind = ['backtest_run', 'validation_run', 'strategy_version'].includes(one('attach'))
    ? one('attach')
    : null;
  return (
    <QuantDossiersPage
      hasOrg={Boolean(member && member.is_active !== false)}
      initialDossier={uuid(one('dossier'))}
      create={one('new') === '1'}
      strategyId={uuid(one('strategy'))}
      attach={attachKind && uuid(one('ref')) ? { kind: attachKind, refId: uuid(one('ref')) } : null}
    />
  );
}
