import { notFound } from 'next/navigation';
import AffectClient from './AffectClient';

/* Development-only QA page (Nov 30 2026) for the affectUI pieces: Reaction Bar, OTP Input,
   Notification Stack and the navbar tray trigger. 404 in production unless SONAR_DEV_FIXTURES=1. */
export const dynamic = 'force-dynamic';
export const metadata = { title: 'affectUI (development)', robots: { index: false } };

export default function AffectUiDevPage() {
  if (process.env.NODE_ENV === 'production' && process.env.SONAR_DEV_FIXTURES !== '1') notFound();
  return <AffectClient />;
}
