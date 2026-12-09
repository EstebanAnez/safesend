import { NextResponse } from 'next/server';
import { checkAdmin } from './admin';
import { RateLimiter, clientKey } from './rateLimit';

const MAX_BODY_BYTES = 32_000;

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'cache-control': 'no-store' } });

export const error = (status: number, message: string) => json({ error: message }, status);

/** Parse a small JSON object body; null if it is too big or not an object. */
export async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return null;
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Returns an error response if the presenter passcode is missing or wrong. */
export function requireAdmin(request: Request): NextResponse | null {
  const check = checkAdmin(request.headers);
  return check.ok ? null : error(check.status, check.message);
}

/**
 * Open (vendor) routes. Two limits, because at a venue every phone on the same
 * Wi-Fi shares one public IP:
 * - per IP, generous (300/min): a room of phones behind one NAT still works;
 * - per invite link, tight (15/min): one link can't be hammered.
 */
const perIp = new RateLimiter(300, 60_000);
const perLink = new RateLimiter(15, 60_000);
export function limitVendor(request: Request, token?: string): NextResponse | null {
  const ipOk = perIp.take(clientKey(request.headers));
  const linkOk = token ? perLink.take(`link:${token}`) : true;
  return ipOk && linkOk ? null : error(429, 'Too many attempts. Wait a minute and try again.');
}

/**
 * Runs a route and, if its database doesn't answer, says so in JSON instead of
 * an empty 500. Logs the kind of error only: a message could carry the URL.
 */
export async function guarded(handler: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await handler();
  } catch (e: unknown) {
    console.error('route failed:', e instanceof Error ? e.name : 'unknown error');
    return error(503, 'SafeSend’s database didn’t answer. Wait a few seconds and try again.');
  }
}

export const nowSeconds = () => Math.floor(Date.now() / 1000);
