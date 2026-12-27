/**
 * A dataset that could not be read (Dec 27 2026). Runners used to return an empty list, so a
 * failed read was recorded as a successful one with nothing in it. Thrown, it is recorded and
 * shown as a source that failed.
 */
export const readError = (error) =>
  Object.assign(new Error(`read failed: ${String(error?.message || error).slice(0, 160)}`), {
    name: 'SourceReadError',
  });
