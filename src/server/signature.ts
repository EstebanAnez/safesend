import { isAddressEqual, recoverTypedDataAddress } from 'viem';
import type { Address, Hex, TypedDataDefinition } from 'viem';
import type { PAYEE_CHECK_TYPES } from '@/payee/eip712';

/**
 * Verifies a payee's EIP-712 signature (D25).
 *
 * 1. A regular wallet (EOA): recover the signer offline.
 * 2. Otherwise a smart wallet: ask the chain. viem's verifyTypedData handles
 *    ERC-1271 (deployed) and ERC-6492 (counterfactual: a Coinbase Smart Wallet
 *    created on a phone a minute ago and never deployed).
 *
 * An RPC failure is reported as `unavailable`, never as an invalid signature,
 * so the UI can say "try again" instead of "this wallet didn't sign".
 */
export type SignatureCheck =
  { ok: true; kind: 'eoa' | 'smart-wallet' } | { ok: false; reason: 'invalid' | 'unavailable' };

/** The only chain capability this needs, so tests can inject a fake. */
export interface TypedDataVerifier {
  verifyTypedData(
    args: {
      address: Address;
      signature: Hex;
    } & TypedDataDefinition<typeof PAYEE_CHECK_TYPES, keyof typeof PAYEE_CHECK_TYPES>,
  ): Promise<boolean>;
}

export async function verifyPayeeSignature(params: {
  address: Address;
  signature: Hex;
  typedData: TypedDataDefinition<typeof PAYEE_CHECK_TYPES, keyof typeof PAYEE_CHECK_TYPES>;
  verifier: TypedDataVerifier | null;
}): Promise<SignatureCheck> {
  const { address, signature, typedData, verifier } = params;
  try {
    const recovered = await recoverTypedDataAddress({ ...typedData, signature });
    if (isAddressEqual(recovered, address)) return { ok: true, kind: 'eoa' };
  } catch {
    // Not a plain 65-byte signature (e.g. ERC-6492 wrapped): fall through to the chain.
  }
  if (!verifier) return { ok: false, reason: 'unavailable' };
  try {
    const valid = await verifier.verifyTypedData({ ...typedData, address, signature });
    return valid ? { ok: true, kind: 'smart-wallet' } : { ok: false, reason: 'invalid' };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}
