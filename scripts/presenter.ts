/**
 * Presenter actions against a deployed demo, from the terminal.
 *
 *   npm run presenter -- add-payee "Esteban test vendor"
 *   npm run presenter -- new-link <payeeId>
 *   npm run presenter -- reset
 *   npm run presenter -- payee <payeeId>          (no passcode needed)
 *
 * DEMO_ADMIN_KEY is read from the environment (.env.local via
 * --env-file-if-exists) and sent only as the x-demo-admin-key header. It is
 * never printed, logged or passed on a command line. SAFESEND_URL overrides
 * the target (default: the live demo).
 */
const BASE = (process.env.SAFESEND_URL ?? 'https://safesend-one.vercel.app').replace(/\/$/, '');

function passcode(): string {
  const key = process.env.DEMO_ADMIN_KEY;
  if (!key) {
    console.error('DEMO_ADMIN_KEY is not set (expected in .env.local).');
    process.exit(1);
  }
  return key;
}

async function post(path: string, body: unknown = {}): Promise<Record<string, unknown>> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-demo-admin-key': passcode() },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    // Only the server's error message and status: never the request.
    console.error(
      `HTTP ${res.status}: ${typeof data.error === 'string' ? data.error : 'request failed'}`,
    );
    process.exit(1);
  }
  return data;
}

const verifyLink = (token: unknown) => `${BASE}/business/verify/${String(token)}`;

async function main() {
  const [command, arg] = process.argv.slice(2);
  switch (command) {
    case 'add-payee': {
      if (!arg) throw new Error('Usage: add-payee "<name>"');
      const r = await post('/api/payee/payees', { name: arg, expectedAddress: '' });
      const payee = r.payee as { id: string; name: string };
      console.log(`Added ${payee.name} (id ${payee.id}).`);
      console.log(`Verify link (one use): ${verifyLink(r.token)}`);
      break;
    }
    case 'new-link': {
      if (!arg) throw new Error('Usage: new-link <payeeId>');
      const r = await post(`/api/payee/payees/${encodeURIComponent(arg)}/invite`);
      console.log(`Verify link (one use): ${verifyLink(r.token)}`);
      break;
    }
    case 'reset': {
      await post('/api/payee/reset');
      console.log('Demo reset to its fixtures.');
      break;
    }
    case 'payee': {
      if (!arg) throw new Error('Usage: payee <payeeId>');
      const res = await fetch(`${BASE}/api/payee/state`, { cache: 'no-store' });
      const state = (await res.json()) as { payees: { id: string }[] };
      const p = state.payees.find((x) => x.id === arg);
      console.log(p ? JSON.stringify(p, null, 2) : `No payee ${arg}.`);
      break;
    }
    default:
      console.error('Commands: add-payee "<name>" | new-link <payeeId> | reset | payee <payeeId>');
      process.exit(1);
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : 'Failed.');
  process.exit(1);
});
