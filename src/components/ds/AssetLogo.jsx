'use client';

import { useEffect, useRef, useState } from 'react';
import { companyLogoUrl } from '@/lib/logo-plate';
import { cx } from './tokens';

/**
 * The issuer's logo in a circle, or the ticker's first letter when there is
 * no logo (crypto, commodities, an unknown symbol, a failed load).
 *
 *   ticker   used for the default logo URL and the letter fallback
 *   src      explicit logo URL; pass null to always show the letter
 */
export function AssetLogo({ ticker, src, size = 40, className }) {
  const [failed, setFailed] = useState(false);
  const imgRef = useRef(null);
  const url = src === undefined ? companyLogoUrl(ticker) : src;
  /* An image that failed before hydration never fires onError: check it. */
  useEffect(() => {
    setFailed(false);
  }, [url]);
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, [url, failed]);
  const letter = (String(ticker || '?').replace(/^[^A-Z0-9]+/i, '') || '?').charAt(0).toUpperCase();
  return (
    <span
      className={cx('ds-asset-logo', className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
      aria-hidden="true"
    >
      {url && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- remote issuer logo, sized by CSS
        <img
          ref={imgRef}
          src={url}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        letter
      )}
    </span>
  );
}
