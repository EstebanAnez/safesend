import type { Address, Hex, TypedDataDomain } from 'viem';
import { BASE_SEPOLIA_CHAIN_ID } from '@/config/chain';
import type { Invite, Org, Payee } from './types';

/**
 * What a payee signs (EIP-712). Free: a signature, never a transaction.
 * No verifyingContract: SafeSend has no contract; the chain id and a
 * one-time nonce bind the signature to this invite on Base Sepolia.
 */
export const PAYEE_CHECK_DOMAIN = {
  name: 'SafeSend Payee Check',
  version: '1',
  chainId: BASE_SEPOLIA_CHAIN_ID,
} as const satisfies TypedDataDomain;

export const PAYEE_CHECK_TYPES = {
  PayeeVerification: [
    { name: 'statement', type: 'string' },
    { name: 'orgId', type: 'string' },
    { name: 'payeeId', type: 'string' },
    { name: 'payeeName', type: 'string' },
    { name: 'wallet', type: 'address' },
    { name: 'chainId', type: 'uint256' },
    { name: 'nonce', type: 'bytes32' },
    { name: 'issuedAt', type: 'uint256' },
    { name: 'expiresAt', type: 'uint256' },
  ],
  AddressChange: [
    { name: 'statement', type: 'string' },
    { name: 'orgId', type: 'string' },
    { name: 'payeeId', type: 'string' },
    { name: 'payeeName', type: 'string' },
    { name: 'currentWallet', type: 'address' },
    { name: 'newWallet', type: 'address' },
    { name: 'chainId', type: 'uint256' },
    { name: 'nonce', type: 'bytes32' },
    { name: 'issuedAt', type: 'uint256' },
    { name: 'expiresAt', type: 'uint256' },
  ],
} as const;

export interface VerificationMessage {
  statement: string;
  orgId: string;
  payeeId: string;
  payeeName: string;
  wallet: Address;
  chainId: bigint;
  nonce: Hex;
  issuedAt: bigint;
  expiresAt: bigint;
}

export interface ChangeMessage {
  statement: string;
  orgId: string;
  payeeId: string;
  payeeName: string;
  currentWallet: Address;
  newWallet: Address;
  chainId: bigint;
  nonce: Hex;
  issuedAt: bigint;
  expiresAt: bigint;
}

/**
 * The server rebuilds the message from the stored invite: the client only
 * sends the wallet and the signature, so it can't choose any field.
 */
export function verificationTypedData(
  org: Pick<Org, 'id' | 'name'>,
  payee: Pick<Payee, 'id' | 'name'>,
  invite: Pick<Invite, 'nonce' | 'issuedAt' | 'expiresAt'>,
  wallet: Address,
) {
  const message: VerificationMessage = {
    statement: `I confirm this wallet receives payments from ${org.name} as ${payee.name}.`,
    orgId: org.id,
    payeeId: payee.id,
    payeeName: payee.name,
    wallet,
    chainId: BigInt(PAYEE_CHECK_DOMAIN.chainId),
    nonce: invite.nonce,
    issuedAt: BigInt(invite.issuedAt),
    expiresAt: BigInt(invite.expiresAt),
  };
  return {
    domain: PAYEE_CHECK_DOMAIN,
    types: PAYEE_CHECK_TYPES,
    primaryType: 'PayeeVerification' as const,
    message,
  };
}

export function changeTypedData(
  org: Pick<Org, 'id' | 'name'>,
  payee: Pick<Payee, 'id' | 'name'>,
  invite: Pick<Invite, 'nonce' | 'issuedAt' | 'expiresAt'>,
  currentWallet: Address,
  newWallet: Address,
) {
  const message: ChangeMessage = {
    statement: `I approve moving ${payee.name}'s payments from ${org.name} to a new wallet. Payments will not go to the new wallet until it is verified too.`,
    orgId: org.id,
    payeeId: payee.id,
    payeeName: payee.name,
    currentWallet,
    newWallet,
    chainId: BigInt(PAYEE_CHECK_DOMAIN.chainId),
    nonce: invite.nonce,
    issuedAt: BigInt(invite.issuedAt),
    expiresAt: BigInt(invite.expiresAt),
  };
  return {
    domain: PAYEE_CHECK_DOMAIN,
    types: PAYEE_CHECK_TYPES,
    primaryType: 'AddressChange' as const,
    message,
  };
}
