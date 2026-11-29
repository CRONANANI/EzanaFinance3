'use client';

/**
 * Quant Lab's Research Dossiers destination. The shared dossier platform
 * (DossierHome, the frosted folder, the same API contract) in Quant Lab
 * mode: personal research by default, the active organization's quant
 * research when the user is a member, quant categories and deliverable
 * types, and links to the user's own strategies and saved runs.
 */
import { useMemo, useState } from 'react';
import { QuantSection } from '@/components/quants/shell/QuantLabShell';
import { DossierHome } from '@/components/org/dossiers/DossierHome';

export function QuantDossiersPage({ hasOrg, initialDossier, create, strategyId, attach }) {
  const [attachDone, setAttachDone] = useState(false);
  const createPreset = useMemo(() => {
    if (!create && !attach) return null;
    return {
      scope: 'personal',
      quant_category: attach?.kind === 'backtest_run' ? 'backtest_report' : 'strategy_research',
      strategy_id: strategyId || '',
    };
  }, [create, attach, strategyId]);
  const addPreset = useMemo(
    () => (attach && !attachDone ? { tab: 'link', kind: attach.kind, refId: attach.refId } : null),
    [attach, attachDone],
  );

  return (
    <QuantSection title="Research dossiers">
      {attach && !attachDone ? (
        <p className="dsr-note" role="status">
          Open the dossier this result belongs in, or create a new one. The run is attached by
          reference with the facts it recorded; nothing is recalculated.{' '}
          <button
            type="button"
            className="dsr-btn dsr-btn--accent"
            onClick={() => setAttachDone(true)}
          >
            Cancel
          </button>
        </p>
      ) : null}
      <DossierHome
        base="/api/quants/dossiers"
        mode="quant"
        hasOrg={hasOrg}
        initialDossier={initialDossier}
        createPreset={create ? createPreset : null}
        addPreset={addPreset}
      />
    </QuantSection>
  );
}

export default QuantDossiersPage;
