'use client';

import { SpeedInsights } from '@vercel/speed-insights/next';
import { withoutShareToken } from '@/lib/security/share-links';

/** Page speed statistics, with the key of a share link left out of the address. */
export const PageSpeed = () => (
  <SpeedInsights beforeSend={(e) => ({ ...e, url: withoutShareToken(e.url) })} />
);
