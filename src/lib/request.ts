/**
 * Every call the browser makes to SafeSend's own API goes through here, so a
 * slow or dead network always ends in a sentence, never in an endless spinner
 * (D45). Venue Wi-Fi fails in four ways, and they need different advice:
 * - offline: nothing answered, or a Wi-Fi sign-in page answered instead.
 * - slow: no answer within the time limit.
 * - server: SafeSend answered, but something behind it (its database, the
 *   Base Sepolia RPC, the block explorer) didn't.
 * - refused: SafeSend understood and said no. Retrying won't help.
 */
export type Failure = 'offline' | 'slow' | 'server' | 'refused';

export type RequestResult<T> =
  { ok: true; value: T } | { ok: false; failure: Failure; message: string };

export const TIMEOUT_MS = 12_000;

interface Options {
  timeoutMs?: number;
  /** For calls that change something: after a timeout it may have happened anyway. */
  changes?: boolean;
}

export async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  { timeoutMs = TIMEOUT_MS, changes = false }: Options = {},
): Promise<RequestResult<T>> {
  let res: Response;
  let text: string;
  try {
    // The signal covers reading the body too, not only the first byte.
    res = await fetch(path, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    text = await res.text();
  } catch (e: unknown) {
    if (e instanceof Error && e.name === 'TimeoutError') {
      const seconds = Math.round(timeoutMs / 1000);
      return {
        ok: false,
        failure: 'slow',
        message: changes
          ? `No answer after ${seconds} seconds. It may still have gone through, so check before you try again.`
          : `No answer after ${seconds} seconds. The connection may be slow. Try again.`,
      };
    }
    return {
      ok: false,
      failure: 'offline',
      message: changes
        ? 'SafeSend can’t be reached, so this may not have gone through. Check the connection, then check before you try again.'
        : 'SafeSend can’t be reached. Check the connection and try again.',
    };
  }

  const data = parseObject(text);
  if (res.ok && data) return { ok: true, value: data as T };
  if (res.ok) {
    return {
      ok: false,
      failure: 'offline',
      message:
        'Something other than SafeSend answered. If this Wi-Fi has a sign-in page, sign in and try again.',
    };
  }
  const said = typeof data?.error === 'string' ? data.error : null;
  return res.status >= 500
    ? {
        ok: false,
        failure: 'server',
        message: said ?? `SafeSend’s server had a problem (HTTP ${res.status}). Try again.`,
      }
    : {
        ok: false,
        failure: 'refused',
        message: said ?? `SafeSend refused this (HTTP ${res.status}).`,
      };
}

function parseObject(text: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
