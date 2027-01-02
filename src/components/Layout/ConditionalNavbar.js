'use client';

import { usePathname } from 'next/navigation';
import { Navbar } from '@/components/Layout/Navbar';
import { PartnerNavbar } from '@/components/partner/PartnerNavbar';
import { useAppContext } from '@/contexts/AppContext';
import { isPartnerShell } from '@/lib/partner-chrome';

/**
 * The Partner navigation while Partner is the active context, the main one otherwise.
 */
export function ConditionalNavbar() {
  const pathname = usePathname();
  const { context } = useAppContext();

  if (
    pathname === '/account-locked' ||
    pathname === '/demo/ended' ||
    pathname?.startsWith('/demo/open')
  ) {
    return null;
  }

  // The Ezana Echo homepage renders its own two-row masthead (wordmark + category
  // nav bar), so the shared marketing top nav is suppressed there only. Other
  // Echo routes (the article reader, archived, author) keep the global chrome.
  if (pathname === '/ezana-echo') {
    return null;
  }

  if (isPartnerShell(pathname, context)) {
    return <PartnerNavbar />;
  }

  return <Navbar />;
}
