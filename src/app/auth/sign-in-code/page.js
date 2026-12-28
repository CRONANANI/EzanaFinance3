import SignInCodeCard from '@/components/auth/SignInCodeCard';
import { safeInternalPath } from '@/lib/sanitize';

export const metadata = {
  title: 'Enter your sign-in code | Ezana Finance',
  description: 'Enter the 6-digit code we emailed you to finish signing in.',
  robots: { index: false },
};

/* Nov 30 2026: the emailed sign-in code step (src/lib/auth/login-otp.js). The middleware sends
   a session here on a new account's first sign-in, and on every sign-in once the member turns
   the code on in Settings. */
export default async function SignInCodePage(props) {
  const searchParams = await props.searchParams;
  const redirectTo =
    safeInternalPath(searchParams?.redirect, '') !== ''
      ? safeInternalPath(searchParams?.redirect)
      : '/home';
  return (
    <div className="signin-dark-lock flex min-h-screen w-full items-center justify-center p-4">
      <SignInCodeCard redirectTo={redirectTo} />
    </div>
  );
}
