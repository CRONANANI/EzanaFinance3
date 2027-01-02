/** One call to the profile's own routes. Resolves to the answer, or throws words to show. */
export async function call(path, method, body) {
  let res;
  try {
    res = await fetch(`/api/professional/${path}`, {
      method,
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('You seem to be offline. Nothing was changed.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(data.error || 'That did not work. Please try again.');
    e.status = res.status;
    throw e;
  }
  return data;
}
