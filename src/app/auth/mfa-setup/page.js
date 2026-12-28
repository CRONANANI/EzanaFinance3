import MfaSetupGateCard from '@/components/auth/MfaSetupGateCard';
import { safeInternalPath } from '@/lib/sanitize';

export const metadata = {
  title: 'Set up two-factor authentication | Ezana Finance',
  description: 'Two-factor authentication is required to continue.',
};

export default async function MfaSetupPage(props) {
  const searchParams = await props.searchParams;
  const redirectTo =
    safeInternalPath(searchParams?.redirect, '') !== ''
      ? safeInternalPath(searchParams?.redirect)
      : '/home';

  return (
    <div className="signin-dark-lock flex min-h-screen w-full items-center justify-center p-4">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute left-1/4 top-0 h-96 w-96 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="absolute bottom-0 right-1/4 h-96 w-96 rounded-full bg-teal-500/10 blur-3xl" />
      </div>
      <MfaSetupGateCard redirectTo={redirectTo} />
    </div>
  );
}
