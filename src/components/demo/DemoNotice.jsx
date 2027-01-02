'use client';

import { useAuth } from '@/components/auth-context';
import { demoEndDate, isDemoScoped } from '@/lib/auth/demo-scope';
import './demo.css';

/** Says on every page of the app that this is a demo account, and when it ends. */
export function DemoNotice() {
  const { user } = useAuth();
  if (!isDemoScoped(user?.app_metadata)) return null;
  return (
    <p className="dmo-notice" role="note">
      <i className="bi bi-easel" aria-hidden="true" />
      Demo account, ends {demoEndDate(user)}
    </p>
  );
}
