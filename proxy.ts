import { NextResponse, type NextRequest } from 'next/server';

// Self-hosted copies (SELF_HOSTED=true) skip the public site and its pricing: the app is the home page.
export function proxy(request: NextRequest) {
  if (process.env.SELF_HOSTED === 'true') return NextResponse.redirect(new URL('/app', request.url));
  return NextResponse.next();
}

export const config = { matcher: ['/', '/pricing'] };
