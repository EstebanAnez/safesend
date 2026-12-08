import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEMO_ORG, DEMO_SEED } from '@/fixtures/payeeDemo';
import { FakeRedis } from '@/test/fakeRedis';
import { UpstashPayeeStore } from './upstash';
import { hashFromRaw, upstashClient } from './upstashClient';

/**
 * The REAL @upstash/redis client against a stubbed REST endpoint that answers
 * the way Upstash does (raw values; HGETALL as a flat array). The fake-Redis
 * contract tests can't catch a client-shape mismatch; this can.
 */
function restEmulator() {
  const db = new FakeRedis();
  async function run(command: (string | number)[]): Promise<unknown> {
    const [cmd, ...args] = command;
    const s = (i: number) => String(args[i]);
    let result: unknown;
    switch (String(cmd).toLowerCase()) {
      case 'get':
        result = await db.get(s(0));
        break;
      case 'set': {
        const rest = args.slice(2).map(String);
        const ex = rest.indexOf('ex');
        result = await db.set(s(0), s(1), {
          nx: rest.includes('nx'),
          ...(ex >= 0 ? { ex: Number(rest[ex + 1]) } : {}),
        });
        break;
      }
      case 'del':
        result = await db.del(...args.map(String));
        break;
      case 'hset': {
        const values: Record<string, string> = {};
        for (let i = 1; i + 1 < args.length; i += 2) values[s(i)] = s(i + 1);
        result = await db.hset(s(0), values);
        break;
      }
      case 'hget':
        result = await db.hget(s(0), s(1));
        break;
      case 'hgetall':
        // Upstash's wire format: a flat array, [] for a missing key.
        result = Object.entries((await db.hgetall(s(0))) ?? {}).flat();
        break;
      case 'rpush':
        result = await db.rpush(s(0), ...args.slice(1).map(String));
        break;
      case 'lrange':
        result = await db.lrange(s(0), Number(args[1]), Number(args[2]));
        break;
      case 'ltrim':
        result = await db.ltrim(s(0), Number(args[1]), Number(args[2]));
        break;
      case 'sadd':
        result = await db.sadd(s(0), ...args.slice(1).map(String));
        break;
      case 'smembers':
        result = await db.smembers(s(0));
        break;
      default:
        throw new Error(`unsupported ${cmd}`);
    }
    return result;
  }
  // One command per request, or (auto-pipelining) a list of them.
  return vi.fn(async (_url: string, init?: { body?: string }) => {
    const body = JSON.parse(init?.body ?? '[]') as unknown[];
    const reply = Array.isArray(body[0])
      ? await Promise.all(
          (body as (string | number)[][]).map(async (c) => ({ result: await run(c) })),
        )
      : { result: await run(body as (string | number)[]) };
    return new Response(JSON.stringify(reply), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('upstashClient with the real @upstash/redis client', () => {
  it('lists payees and runs the store end to end', async () => {
    vi.stubGlobal('fetch', restEmulator());
    const store = new UpstashPayeeStore(
      upstashClient({ url: 'https://example.invalid', token: 'test-token' }),
    );
    await store.reset(DEMO_SEED);
    expect(await store.getOrg(DEMO_ORG.id)).toEqual(DEMO_ORG);
    expect((await store.listPayees(DEMO_ORG.id)).map((p) => p.id).sort()).toEqual(
      DEMO_SEED.payees.map((p) => p.id).sort(),
    );
    expect((await store.getPayee(DEMO_ORG.id, 'cafe-yungas'))?.name).toBe('Café Yungas');
    expect(await store.listPayouts(DEMO_ORG.id)).toEqual(DEMO_SEED.payouts.map((p) => ({ ...p })));
    const tx = `0x${'ab'.repeat(32)}`;
    expect(await store.claimTransaction(tx)).toBe(true);
    expect(await store.claimTransaction(tx)).toBe(false);
  });

  it('an empty hash is an empty payee list', async () => {
    vi.stubGlobal('fetch', restEmulator());
    const store = new UpstashPayeeStore(
      upstashClient({ url: 'https://example.invalid', token: 'test-token' }),
    );
    expect(await store.listPayees('nobody')).toEqual([]);
  });
});

describe('hashFromRaw', () => {
  it('reads the flat array Upstash returns', () => {
    expect(hashFromRaw(['a', '{"x":1}', 'b', '2'])).toEqual({ a: '{"x":1}', b: '2' });
    expect(hashFromRaw([])).toBeNull();
    expect(hashFromRaw(null)).toBeNull();
    expect(hashFromRaw({ a: '1' })).toEqual({ a: '1' });
  });
});
