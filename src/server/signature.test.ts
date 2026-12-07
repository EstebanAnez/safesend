// @vitest-environment node
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import type { Hex } from 'viem';
import { describe, expect, it, vi } from 'vitest';
import { DEMO_ORG, DEMO_PAYEES } from '@/fixtures/payeeDemo';
import { verificationTypedData } from '@/payee/eip712';
import type { Invite } from '@/payee/types';
import { verifyPayeeSignature } from './signature';
import type { TypedDataVerifier } from './signature';

// Ephemeral test key: generated in memory per run, never written or printed.
const signer = privateKeyToAccount(generatePrivateKey());
const payee = DEMO_PAYEES[3]!;
const invite: Invite = {
  token: 't',
  orgId: DEMO_ORG.id,
  payeeId: payee.id,
  purpose: 'verify',
  nonce: `0x${'ab'.repeat(32)}`,
  issuedAt: 1_800_000_000,
  expiresAt: 1_800_003_600,
  usedAt: null,
};
const typedData = verificationTypedData(DEMO_ORG, payee, invite, signer.address);

describe('verifyPayeeSignature', () => {
  it('accepts a regular wallet signature offline, without touching the chain', async () => {
    const signature = await signer.signTypedData(typedData);
    const verifier = { verifyTypedData: vi.fn() };
    expect(
      await verifyPayeeSignature({ address: signer.address, signature, typedData, verifier }),
    ).toEqual({
      ok: true,
      kind: 'eoa',
    });
    expect(verifier.verifyTypedData).not.toHaveBeenCalled();
  });

  it('rejects a signature over different content (a changed nonce)', async () => {
    const signature = await signer.signTypedData({
      ...typedData,
      message: { ...typedData.message, nonce: `0x${'cd'.repeat(32)}` as Hex },
    });
    const verifier: TypedDataVerifier = { verifyTypedData: async () => false };
    expect(
      await verifyPayeeSignature({ address: signer.address, signature, typedData, verifier }),
    ).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('asks the chain for smart-wallet signatures (ERC-1271 / ERC-6492)', async () => {
    const wrapped =
      `0x${'00'.repeat(200)}6492649264926492649264926492649264926492649264926492649264926492` as Hex;
    const verifier = { verifyTypedData: vi.fn(async () => true) };
    const r = await verifyPayeeSignature({
      address: signer.address,
      signature: wrapped,
      typedData,
      verifier,
    });
    expect(r).toEqual({ ok: true, kind: 'smart-wallet' });
    expect(verifier.verifyTypedData).toHaveBeenCalledOnce();
  });

  it('reports an RPC failure as unavailable, never as an invalid signature', async () => {
    const wrapped = `0x${'00'.repeat(200)}` as Hex;
    const failing: TypedDataVerifier = {
      verifyTypedData: async () => {
        throw new Error('rate limited');
      },
    };
    expect(
      await verifyPayeeSignature({
        address: signer.address,
        signature: wrapped,
        typedData,
        verifier: failing,
      }),
    ).toEqual({
      ok: false,
      reason: 'unavailable',
    });
    expect(
      await verifyPayeeSignature({
        address: signer.address,
        signature: wrapped,
        typedData,
        verifier: null,
      }),
    ).toEqual({
      ok: false,
      reason: 'unavailable',
    });
  });
});
