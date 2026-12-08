import { NextResponse, type NextRequest } from 'next/server';

// Send people without a login cookie to the right login page. The API still checks the token on every call.
// Staff use vidya_token (/login); parents use vidya_parent (/parent/login). The two never open each other's pages.
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const go = (to: string) => NextResponse.redirect(new URL(to, req.url));
  if (pathname === '/parent' || pathname.startsWith('/parent/')) {
    const parent = req.cookies.has('vidya_parent');
    if (!parent && pathname !== '/parent/login') return go('/parent/login');
    if (parent && pathname === '/parent/login') return go('/parent');
    return NextResponse.next();
  }
  const loggedIn = req.cookies.has('vidya_token');
  if (!loggedIn && pathname !== '/login') return go('/login');
  if (loggedIn && pathname === '/login') return go('/home');
  return NextResponse.next();
}

export const config = { matcher: ['/((?!api|_next|favicon.ico|sw.js).*)'] };
