'use client';

/**
 * DossierHome: the browse, open and create loop for Research Dossiers.
 * The open dossier lives in the page address (?dossier=<id>) so it can be
 * linked. Used by the Research Library's Dossiers view and by Quant Lab.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DossierBrowser } from './DossierBrowser';
import { DossierWorkspace } from './DossierWorkspace';
import { DossierCreateDialog } from './DossierDialogs';
import { dossierApi } from './dossier-api';

function writeParam(key, value) {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  try {
    window.history.replaceState(window.history.state, '', url.toString());
  } catch {
    /* the address could not be updated; the page is unaffected */
  }
}

export function DossierHome({
  base = '/api/org/dossiers',
  mode = 'org',
  hasOrg = true,
  initialDossier = null,
  createPreset = null,
  addPreset = null,
  initialView,
}) {
  const api = useMemo(() => dossierApi(base), [base]);
  const [openId, setOpenId] = useState(initialDossier);
  const [creating, setCreating] = useState(Boolean(createPreset));
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => writeParam('dossier', openId), [openId]);
  const open = useCallback((id) => {
    setOpenId(id);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return (
    <div className="dsr-home">
      {openId ? (
        <DossierWorkspace
          key={openId}
          api={api}
          dossierId={openId}
          addPreset={addPreset}
          onBack={() => setOpenId(null)}
          onChanged={() => setReloadKey((n) => n + 1)}
        />
      ) : (
        <DossierBrowser
          api={api}
          mode={mode}
          hasOrg={hasOrg}
          onOpen={open}
          onCreate={() => setCreating(true)}
          reloadKey={reloadKey}
          initialView={initialView}
        />
      )}
      <DossierCreateDialog
        open={creating}
        onClose={() => setCreating(false)}
        api={api}
        mode={mode}
        hasOrg={hasOrg}
        preset={createPreset || {}}
        onCreated={(d) => {
          setCreating(false);
          setReloadKey((n) => n + 1);
          open(d.id);
        }}
      />
    </div>
  );
}

export default DossierHome;
