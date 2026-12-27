'use client';

import '@/components/Layout/nav-sonar-dark.css';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { EzanaNavLogo } from '@/components/brand/EzanaNavLogo';
import { usePathname } from 'next/navigation';
import { clearLocalAuth } from '@/lib/clear-auth';
import { AnimatedNav } from '@/components/ui/AnimatedNav';
import '@/components/ui/animated-nav.css';
import '@/app/(dashboard)/partner.css';
import { MobileAuthNavDrawer } from '@/components/Layout/MobileAuthNavDrawer';
import GettingStartedChecklist from '@/components/onboarding/GettingStartedChecklist';
import { ProfileMenu } from '@/components/Layout/ProfileMenu';
import { useAuth } from '@/components/AuthProvider';

export function PartnerNavbar() {
  const pathname = usePathname();
  const { user } = useAuth() || {};
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    // The same local clear as the main navbar; never awaited, so it can't hang.
    clearLocalAuth();
    // Authoritative server sign-out → clears the session cookie and redirects to
    // the login chooser, so partners land fully signed out.
    window.location.href = '/api/auth/signout';
  };

  const partnerNavItems = [
    {
      id: 1,
      title: 'Home',
      url: '/partner-home',
      icon: 'bi-house-door',
      isActive: pathname === '/partner-home',
    },
    {
      id: 2,
      title: 'Dashboard',
      url: '/partner-dashboard',
      icon: 'bi-speedometer2',
      isActive:
        pathname?.includes('partner-dashboard') &&
        !pathname?.includes('/competitions') &&
        !pathname?.includes('/welcome'),
    },
    {
      id: 5,
      title: 'Competitions',
      url: '/partner-dashboard/competitions',
      icon: 'bi-trophy',
      isActive:
        pathname?.includes('/partner-dashboard/competitions') ||
        pathname?.includes('/partner-dashboard/welcome'),
    },
    {
      id: 3,
      title: 'Community',
      url: '/partner-community',
      icon: 'bi-people',
      isActive: pathname?.includes('partner-community'),
    },
    {
      id: 4,
      title: 'Content Studio',
      url: '/partner-learning',
      icon: 'bi-mortarboard',
      isActive: pathname?.includes('partner-learning'),
    },
  ];

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  /* Sonar is white in every version of the app, and so is the bar above it (nav-sonar-dark.css). */
  const onSonar = pathname === '/sonar' || pathname?.startsWith('/sonar/');

  return (
    <nav className={`main-nav partner-nav${onSonar ? ' main-nav--sonar' : ''}`} id="partnerNav">
      <div className="nav-container">
        <div className="nav-left-zone">
          <Link
            href="/partner-home"
            className="nav-brand nav-home-btn partner-brand"
            title="Partner Hub"
          >
            <EzanaNavLogo />
          </Link>
          <div className="partner-badge-nav">
            <i className="bi bi-patch-check-fill" />
            <span>Partner</span>
          </div>
          <GettingStartedChecklist variant="partner" />
        </div>

        <AnimatedNav items={partnerNavItems} accentColor="#d4a853" />

        <div className="nav-actions">
          {/* Dec 7 2026: the same account menu as the member navbar (ProfileMenu): one
              profile icon opening My profile, Settings, Help Center and Log out, in place
              of the separate gear and log out icons. Phones keep them in the drawer. */}
          <ProfileMenu user={user} onLogout={handleLogout} />
          <button
            className="mobile-hamburger"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            type="button"
            aria-label="Toggle menu"
            aria-expanded={mobileMenuOpen}
          >
            <i className={`bi ${mobileMenuOpen ? 'bi-x-lg' : 'bi-list'}`} />
          </button>
        </div>

        <MobileAuthNavDrawer
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          variant="partner"
          onLogout={handleLogout}
        />
      </div>
    </nav>
  );
}
