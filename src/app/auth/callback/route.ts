import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isAllowedGoogleUser } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_PUBLISHABLE_KEY;
  const code = request.nextUrl.searchParams.get('code');

  if (!url || !key) {
    return NextResponse.redirect(new URL('/login?error=setup', request.url));
  }
  if (!code) {
    return NextResponse.redirect(new URL('/login?error=oauth', request.url));
  }

  let response = NextResponse.redirect(new URL('/', request.url));
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    return NextResponse.redirect(new URL('/login?error=oauth', request.url));
  }

  if (!isAllowedGoogleUser(data.user.email, data.user.app_metadata.provider)) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      return NextResponse.redirect(new URL('/login?error=session', request.url));
    }
    response.headers.set('Location', new URL('/login?error=not-allowed', request.url).toString());
  }

  return response;
}
