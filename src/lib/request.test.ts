import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestJson } from './request';

const answer = (fn: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(fn));
const response = (body: string, status = 200) =>
  ({ ok: status < 400, status, text: async () => body }) as Response;

afterEach(() => vi.unstubAllGlobals());

describe('requestJson', () => {
  it('returns the parsed answer', async () => {
    answer(async () => response('{"a":1}'));
    expect(await requestJson('/x')).toEqual({ ok: true, value: { a: 1 } });
  });

  it('says the connection is down, and asks before repeating a change', async () => {
    answer(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await requestJson('/x')).toMatchObject({ ok: false, failure: 'offline' });
    expect(await requestJson('/x', {}, { changes: true })).toMatchObject({
      message: expect.stringContaining('check before you try again') as string,
    });
  });

  it('gives up on a call that never answers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_: string, init: RequestInit) =>
          new Promise((_resolve, reject) =>
            init.signal?.addEventListener('abort', () => reject(init.signal?.reason as Error)),
          ),
      ),
    );
    expect(await requestJson('/x', {}, { timeoutMs: 20 })).toMatchObject({
      ok: false,
      failure: 'slow',
    });
  });

  it('does not mistake a Wi-Fi sign-in page for an answer', async () => {
    answer(async () => response('<html>Welcome to Hotel Wi-Fi</html>'));
    expect(await requestJson('/x')).toMatchObject({
      failure: 'offline',
      message: expect.stringContaining('sign-in page') as string,
    });
  });

  it('tells a server problem from a refusal, and repeats what the server said', async () => {
    answer(async () => response('{"error":"The demo database didn’t answer."}', 503));
    expect(await requestJson('/x')).toEqual({
      ok: false,
      failure: 'server',
      message: 'The demo database didn’t answer.',
    });
    answer(async () => response('', 500));
    expect(await requestJson('/x')).toMatchObject({ failure: 'server' });
    answer(async () => response('{"error":"Wrong or missing presenter passcode."}', 401));
    expect(await requestJson('/x')).toMatchObject({ failure: 'refused' });
  });
});
