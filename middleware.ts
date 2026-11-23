import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isAllowedGoogleUser } from './src/lib/auth';

export async function middleware(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_FAMILY_FINANCE_SUPABASE_PUBLISHABLE_KEY;
  const isPublicAuthRoute = request.nextUrl.pathname === '/login' || request.nextUrl.pathname === '/auth/callback';

  if (!url || !key) {
    if (isPublicAuthRoute) return NextResponse.next();
    return NextResponse.redirect(new URL('/login?error=setup', request.url));
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  if (isPublicAuthRoute) return response;

  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !isAllowedGoogleUser(user?.email, user?.app_metadata.provider)) {
    const loginUrl = new URL('/login', request.url);
    if (error && error.name !== 'AuthSessionMissingError') loginUrl.searchParams.set('error', 'session');
    else if (user) loginUrl.searchParams.set('error', 'not-allowed');
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
