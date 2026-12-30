import { NextResponse } from 'next/server';
import { INSTALL_SHOWN_COOKIE, INSTALL_SHOWN_MAX_AGE } from '@/client/install/shown';

/** Says nothing about the user, only about this browser, and the page has to read it: no session and not HttpOnly. */
export function POST(): NextResponse {
  const response = new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'private, no-store' } });
  response.cookies.set(INSTALL_SHOWN_COOKIE, '1', { sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: INSTALL_SHOWN_MAX_AGE });
  return response;
}
