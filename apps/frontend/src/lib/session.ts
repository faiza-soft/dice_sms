import { NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from './auth';

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days — matches the backend JWT's expiresIn

export function setSessionCookie(response: NextResponse, accessToken: string) {
  response.cookies.set(SESSION_COOKIE_NAME, accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.delete(SESSION_COOKIE_NAME);
}
