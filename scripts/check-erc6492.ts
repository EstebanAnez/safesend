/**
 * npm run check:6492
 *
 * End-to-end check that SafeSend verifies a signature from an UNDEPLOYED
 * Coinbase Smart Wallet (ERC-6492), the main path when a judge creates a wallet
 * on stage. Read-only: it signs locally and calls eth_call; it never sends a
 * transaction and needs no funds.
 *
 * Requires BASE_SEPOLIA_RPC_URL (server-only). It deliberately refuses the
 * public endpoint, and never prints the URL (it usually contains an API key).
 * The owner key is generated in memory for this run and never written or printed.
 * Note: on stage the owner is a passkey (WebAuthn); here it is a local key.
 * The ERC-6492 wrapping and the counterfactual validation path are the same.
 */
import { createPublicClient, http } from 'viem';
import { toCoinbaseSmartAccount } from 'viem/account-abstraction';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { baseSepolia } from 'viem/chains';
import { DEMO_ORG, DEMO_PAYEES } from '../src/fixtures/payeeDemo';
import { verificationTypedData } from '../src/payee/eip712';
import type { Invite } from '../src/payee/types';
import { verifyPayeeSignature } from '../src/server/signature';

async function main(): Promise<number> {
  const url = process.env.BASE_SEPOLIA_RPC_URL?.trim();
  if (!url) {
    console.error(
      'BASE_SEPOLIA_RPC_URL is not set. This check must run against that RPC, not the public one.',
    );
    return 2;
  }

  const client = createPublicClient({ chain: baseSepolia, transport: http(url) });
  const owner = privateKeyToAccount(generatePrivateKey());
  const account = await toCoinbaseSmartAccount({ client, owners: [owner], version: '1.1' });

  const code = await client.getCode({ address: account.address });
  const deployed = code !== undefined && code !== '0x';
  console.log(`Smart wallet (ephemeral): ${account.address}  deployed: ${deployed}`);
  if (deployed) {
    console.error('Expected an undeployed (counterfactual) wallet.');
    return 1;
  }

  const payee = DEMO_PAYEES[3]!;
  const now = Math.floor(Date.now() / 1000);
  const invite: Invite = {
    token: 'check-6492',
    orgId: DEMO_ORG.id,
    payeeId: payee.id,
    purpose: 'verify',
    nonce: `0x${'5a'.repeat(32)}`,
    issuedAt: now,
    expiresAt: now + 600,
    usedAt: null,
  };
  const typedData = verificationTypedData(DEMO_ORG, payee, invite, account.address);
  const signature = await account.signTypedData(typedData);
  console.log(
    `Signature: ${signature.length / 2 - 1} bytes, ERC-6492 wrapped: ${signature.endsWith('6492649264926492649264926492649264926492649264926492649264926492')}`,
  );

  const good = await verifyPayeeSignature({
    address: account.address,
    signature,
    typedData,
    verifier: client,
  });
  const tampered = await verifyPayeeSignature({
    address: account.address,
    signature,
    typedData: { ...typedData, message: { ...typedData.message, payeeName: 'Someone else' } },
    verifier: client,
  });
  console.log('Genuine signature:', JSON.stringify(good));
  console.log('Tampered message: ', JSON.stringify(tampered));

  const pass =
    good.ok && good.kind === 'smart-wallet' && !tampered.ok && tampered.reason === 'invalid';
  console.log(pass ? 'PASS: ERC-6492 verification works against BASE_SEPOLIA_RPC_URL.' : 'FAIL');
  return pass ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    // Never print the RPC URL: report only the error type and message.
    console.error(
      'check:6492 failed:',
      error instanceof Error ? error.message.split(String.fromCharCode(10))[0] : 'unknown error',
    );
    process.exit(1);
  },
);
