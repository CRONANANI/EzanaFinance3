import { createServerClient } from '@supabase/ssr';
import { sessionIdFromAccessToken } from '@/lib/auth/login-otp';

/**
 * The caller's user and Supabase session id, from the REQUEST cookies only (never a body id).
 * Same SSR-client pattern as /api/auth/mfa/*.
 */
export async function sessionFromRequest(request) {
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll() {},
      },
    },
  );
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { user: null, sessionId: null };
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return { user, sessionId: sessionIdFromAccessToken(session?.access_token) };
}
