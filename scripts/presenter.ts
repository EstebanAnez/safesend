/**
 * Presenter actions against a deployed demo, from the terminal.
 *
 *   npm run presenter -- add-payee "Esteban test vendor"
 *   npm run presenter -- new-link <payeeId>
 *   npm run presenter -- reset
 *   npm run presenter -- payee <payeeId>          (no passcode needed)
 *   npm run presenter -- stage-cooling-off ["<name>"]
 *
 * stage-cooling-off sets up the "stolen phone" step after a reset: a new payee
 * verified by one throwaway key, then moved to a second throwaway key through
 * the real change flow (old key approves, new key verifies). It signs EIP-712
 * messages only: no transaction, no gas, nothing onchain. The keys live in
 * memory for this run and are never printed or saved.
 *
 * DEMO_ADMIN_KEY is read from the environment (.env.local via
 * --env-file-if-exists) and sent only as the x-demo-admin-key header. It is
 * never printed, logged or passed on a command line. SAFESEND_URL overrides
 * the target (default: the live demo).
 */
import type { PrivateKeyAccount } from 'viem/accounts';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { changeTypedData, verificationTypedData } from '@/payee/eip712';
import type { ChangeAlert } from '@/payee/types';
import type { ChangeApproved, ChangeInviteView, InviteView } from '@/payee/views';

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

/** A GET or POST to a vendor endpoint: no passcode, just like the payee's phone. */
async function vendor<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json' },
    cache: 'no-store',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    console.error(`HTTP ${res.status}: ${data.error ?? 'request failed'}`);
    process.exit(1);
  }
  return data;
}

async function adminGet<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'x-demo-admin-key': passcode() },
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    console.error(`HTTP ${res.status}: ${data.error ?? 'request failed'}`);
    process.exit(1);
  }
  return data;
}

/** Sign a verification link with `account`, the way the payee's phone does. */
async function verifyWith(token: string, account: PrivateKeyAccount) {
  const view = await vendor<InviteView>(`/api/payee/invite/${encodeURIComponent(token)}`);
  const signature = await account.signTypedData(
    verificationTypedData(view.org, view.payee, view.invite, account.address),
  );
  await vendor('/api/payee/verify', { token, wallet: account.address, signature });
}

async function stageCoolingOff(name: string) {
  // Throwaway keys: generated here, held in memory, never printed or saved.
  const oldWallet = privateKeyToAccount(generatePrivateKey());
  const newWallet = privateKeyToAccount(generatePrivateKey());

  const added = await post('/api/payee/payees', { name, expectedAddress: '' });
  const payee = added.payee as { id: string; name: string };
  await verifyWith(String(added.token), oldWallet);

  const link = await post(`/api/payee/payees/${encodeURIComponent(payee.id)}/change-link`);
  const changeToken = String(link.token);
  const view = await vendor<ChangeInviteView>(
    `/api/payee/change/${encodeURIComponent(changeToken)}`,
  );
  const approval = await oldWallet.signTypedData(
    changeTypedData(view.org, view.payee, view.invite, oldWallet.address, newWallet.address),
  );
  const approved = await vendor<ChangeApproved>('/api/payee/change/approve', {
    token: changeToken,
    currentWallet: oldWallet.address,
    newAddress: newWallet.address,
    signature: approval,
  });
  await verifyWith(approved.completionToken, newWallet);

  const { alerts } = await adminGet<{ alerts: ChangeAlert[] }>(
    `/api/payee/payees/${encodeURIComponent(payee.id)}/alerts`,
  );
  const alert = alerts.find((a) => a.response === null);
  console.log(`Staged ${payee.name} (id ${payee.id}): address changed, cooling off for 48 hours.`);
  console.log(`  Old address: ${oldWallet.address}`);
  console.log(
    `  New address: ${newWallet.address} (paste this into a payout row to show the hold)`,
  );
  console.log('  Signatures only: nothing was sent onchain.');
  if (alert) console.log(`"Was this you?" link: ${BASE}/business/alert/${alert.token}`);
  console.log('The QR code for that link is in Payees > Messages for this payee.');
}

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
    case 'stage-cooling-off': {
      await stageCoolingOff(arg ?? 'Salar Components SRL');
      break;
    }
    default:
      console.error(
        'Commands: add-payee "<name>" | new-link <payeeId> | reset | payee <payeeId> | stage-cooling-off ["<name>"]',
      );
      process.exit(1);
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : 'Failed.');
  process.exit(1);
});
