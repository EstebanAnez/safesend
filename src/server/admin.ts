import { timingSafeEqual } from 'node:crypto';

/**
 * Payer actions (create payee, new link, upload, pay, reset) need the presenter
 * passcode in the `x-demo-admin-key` header. DEMO_ADMIN_KEY is server-only and
 * never NEXT_PUBLIC_. Unset in production means payer actions are refused; unset
 * locally means they're allowed, so development works out of the box.
 */
export const ADMIN_HEADER = 'x-demo-admin-key';

export type AdminCheck = { ok: true } | { ok: false; status: 401 | 503; message: string };

export function checkAdmin(headers: Headers, env: NodeJS.ProcessEnv = process.env): AdminCheck {
  const expected = env.DEMO_ADMIN_KEY?.trim();
  if (!expected) {
    return env.NODE_ENV === 'production'
      ? {
          ok: false,
          status: 503,
          message: 'Payer actions are disabled: the demo passcode is not configured.',
        }
      : { ok: true };
  }
  const given = headers.get(ADMIN_HEADER)?.trim() ?? '';
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  const match = a.length === b.length && timingSafeEqual(a, b);
  return match
    ? { ok: true }
    : { ok: false, status: 401, message: 'Wrong or missing presenter passcode.' };
}
