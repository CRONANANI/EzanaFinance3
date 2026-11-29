/**
 * Browser client for the dossier API. One shape for both homes:
 *   base '/api/org/dossiers'    the Research Library (active organization)
 *   base '/api/quants/dossiers' Quant Lab (personal plus active organization)
 * Every answer is { ok, status, data } or { ok: false, status, error }; the
 * server decides every permission, this only carries requests.
 */

async function call(url, opts = {}) {
  try {
    const res = await fetch(url, { cache: 'no-store', ...opts });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, error: data?.error || 'Request failed.' };
    return { ok: true, status: res.status, data };
  } catch {
    return { ok: false, status: 0, error: 'Network error. Check your connection and retry.' };
  }
}

const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body || {}),
});

export function dossierApi(base = '/api/org/dossiers') {
  const enc = encodeURIComponent;
  return {
    base,
    list: (params) => call(`${base}?${new URLSearchParams(params || {}).toString()}`),
    detail: (id) => call(`${base}/${enc(id)}`),
    create: (body) => call(base, json('POST', body)),
    update: (id, body) => call(`${base}/${enc(id)}`, json('PATCH', body)),
    archive: (id) => call(`${base}/${enc(id)}`, { method: 'DELETE' }),
    workflow: (id, action, note) =>
      call(`${base}/${enc(id)}/workflow`, json('POST', { action, note })),
    follow: (id, followed) => call(`${base}/${enc(id)}/follow`, json('POST', { followed })),
    upload: (id, file, meta = {}) => {
      const fd = new FormData();
      fd.append('file', file);
      for (const [k, v] of Object.entries(meta)) if (v != null && v !== '') fd.append(k, v);
      return call(`${base}/${enc(id)}/deliverables`, { method: 'POST', body: fd });
    },
    uploadVersion: (id, deliverableId, file) => {
      const fd = new FormData();
      fd.append('file', file);
      return call(`${base}/${enc(id)}/deliverables/${enc(deliverableId)}`, {
        method: 'POST',
        body: fd,
      });
    },
    link: (id, body) => call(`${base}/${enc(id)}/deliverables`, json('POST', body)),
    reorder: (id, order) => call(`${base}/${enc(id)}/deliverables`, json('PATCH', { order })),
    patchDeliverable: (id, did, body) =>
      call(`${base}/${enc(id)}/deliverables/${enc(did)}`, json('PATCH', body)),
    removeDeliverable: (id, did) =>
      call(`${base}/${enc(id)}/deliverables/${enc(did)}`, { method: 'DELETE' }),
    open: (id, did, version) =>
      call(
        `${base}/${enc(id)}/deliverables/${enc(did)}${version ? `?version=${enc(version)}` : ''}`,
      ),
    versions: (id, did) => call(`${base}/${enc(id)}/deliverables/${enc(did)}?versions=1`),
    pickers: () => call(`${base}/pickers`),
    share: (id) => call(`${base}/${enc(id)}/share`, json('POST', {})),
    requirements: () => call(`${base}/requirements`),
  };
}
