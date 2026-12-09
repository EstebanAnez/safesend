import {
  concat,
  decodeEventLog,
  encodeAbiParameters,
  encodeFunctionData,
  encodePacked,
  keccak256,
  parseAbi,
  parseAbiParameters,
  toHex,
  zeroAddress,
  zeroHash,
} from 'viem';
import type { Address, Hex } from 'viem';
import { sameAddress } from '@/risk/address';
import type { Org, Payee, VerifiedAddress } from './types';

/**
 * Onchain verification stamps (D34): a verified payee can be published as an
 * Ethereum Attestation Service (EAS) attestation on Base Sepolia, so anyone
 * can check "this payer verified this wallet" without trusting SafeSend's
 * database. Pure: builds calls and reads logs; the wallet and chain are
 * supplied by callers.
 *
 * - Attester: the org's payer wallet (it sends the transaction).
 * - Recipient: the payee's verified wallet.
 * - Data: no names. The payee is referenced by a salted hash (`payeeRef`):
 *   payee ids are slugs of names, so an unsalted hash could be reversed by
 *   hashing guessed names. The salt is random and stays on the server.
 *   The payee's EIP-712 signature is referenced by its hash.
 * - Public and permanent: the stamp links the payer wallet to the payee
 *   wallet for anyone to see. Revoking marks it revoked; it doesn't erase it.
 * - Revocable: an address change makes the old stamp stale; the payer revokes it.
 */

/** EAS predeploys on Base (OP Stack), read from the chain on 2026-12-08: EAS 1.4.1-beta.3. */
export const EAS_ADDRESS: Address = '0x4200000000000000000000000000000000000021';
export const SCHEMA_REGISTRY_ADDRESS: Address = '0x4200000000000000000000000000000000000020';
export const EASSCAN_BASE_URL = 'https://base-sepolia.easscan.org' as const;

export const PAYEE_SCHEMA =
  'bytes32 payeeRef,string method,uint64 verifiedAt,bytes32 signatureHash' as const;
export const PAYEE_SCHEMA_REVOCABLE = true;

/** EAS schema UID: keccak256(abi.encodePacked(schema, resolver, revocable)). */
export const PAYEE_SCHEMA_UID: Hex = keccak256(
  encodePacked(['string', 'address', 'bool'], [PAYEE_SCHEMA, zeroAddress, PAYEE_SCHEMA_REVOCABLE]),
);

export const EAS_ABI = parseAbi([
  'struct AttestationRequestData { address recipient; uint64 expirationTime; bool revocable; bytes32 refUID; bytes data; uint256 value; }',
  'struct AttestationRequest { bytes32 schema; AttestationRequestData data; }',
  'struct RevocationRequestData { bytes32 uid; uint256 value; }',
  'struct RevocationRequest { bytes32 schema; RevocationRequestData data; }',
  'function attest(AttestationRequest request) payable returns (bytes32)',
  'function revoke(RevocationRequest request) payable',
  'event Attested(address indexed recipient, address indexed attester, bytes32 uid, bytes32 indexed schemaUID)',
  'event Revoked(address indexed recipient, address indexed attester, bytes32 uid, bytes32 indexed schemaUID)',
]);

export const SCHEMA_REGISTRY_ABI = parseAbi([
  'struct SchemaRecord { bytes32 uid; address resolver; bool revocable; string schema; }',
  'function register(string schema, address resolver, bool revocable) returns (bytes32)',
  'function getSchema(bytes32 uid) view returns (SchemaRecord)',
]);

export interface Call {
  to: Address;
  data: Hex;
}

/** A published stamp, stored with the verified address it attests. */
export type Attestation = NonNullable<VerifiedAddress['attestation']>;

/**
 * A name-free reference to a payee: keccak256(salt ‖ "safesend:<orgId>:<payeeId>").
 * Without the server-held random salt it can't be linked to a payee name.
 */
export function payeeRef(salt: Hex, orgId: string, payeeId: string): Hex {
  return keccak256(concat([salt, toHex(`safesend:${orgId}:${payeeId}`)]));
}

/** A salt is exactly 32 bytes of hex. */
export const isSalt = (v: unknown): v is Hex =>
  typeof v === 'string' && /^0x[0-9a-f]{64}$/i.test(v);

/** The payee with a salt: the existing one, or the fresh one the server made. */
export function withAttestationSalt(payee: Payee, fresh: Hex): Payee {
  return isSalt(payee.attestationSalt) ? payee : { ...payee, attestationSalt: fresh };
}

export type PublishProblem = 'not-verified' | 'not-signature' | 'already-published';

/**
 * Only a signature verification is stamped onchain: the stamp claims the payee
 * proved control of the wallet. A manual re-verification or seeded demo data
 * can't make that claim.
 */
export function checkPublishable(payee: Payee): PublishProblem | null {
  const v = payee.verified;
  if (!v) return 'not-verified';
  if (v.method !== 'signature' || !v.signature) return 'not-signature';
  if (v.attestation) return 'already-published';
  return null;
}

export function publishProblemText(p: PublishProblem): string {
  return {
    'not-verified': 'This payee has no verified wallet to publish.',
    'not-signature':
      'Only a wallet the payee verified with a signature can be published onchain. Manual and demo verifications can’t.',
    'already-published': 'This verification is already onchain.',
  }[p];
}

export function encodePayeeData(orgId: string, payee: Payee): Hex {
  const v = payee.verified;
  if (!v?.signature) throw new Error('encodePayeeData needs a signature verification');
  if (!isSalt(payee.attestationSalt)) throw new Error('encodePayeeData needs the payee salt');
  return encodeAbiParameters(parseAbiParameters(PAYEE_SCHEMA), [
    payeeRef(payee.attestationSalt, orgId, payee.id),
    v.method,
    BigInt(v.verifiedAt),
    keccak256(v.signature),
  ]);
}

/** The EAS `attest` call for a payee's current verified wallet. */
export function buildAttestCall(org: Org, payee: Payee): Call {
  const v = payee.verified;
  if (!v) throw new Error('buildAttestCall needs a verified payee');
  return {
    to: EAS_ADDRESS,
    data: encodeFunctionData({
      abi: EAS_ABI,
      functionName: 'attest',
      args: [
        {
          schema: PAYEE_SCHEMA_UID,
          data: {
            recipient: v.address,
            expirationTime: 0n,
            revocable: PAYEE_SCHEMA_REVOCABLE,
            refUID: zeroHash,
            data: encodePayeeData(org.id, payee),
            value: 0n,
          },
        },
      ],
    }),
  };
}

export function buildRevokeCall(uid: Hex): Call {
  return {
    to: EAS_ADDRESS,
    data: encodeFunctionData({
      abi: EAS_ABI,
      functionName: 'revoke',
      args: [{ schema: PAYEE_SCHEMA_UID, data: { uid, value: 0n } }],
    }),
  };
}

/** One-time schema registration (reverts if it already exists, so check first). */
export function buildRegisterSchemaCall(): Call {
  return {
    to: SCHEMA_REGISTRY_ADDRESS,
    data: encodeFunctionData({
      abi: SCHEMA_REGISTRY_ABI,
      functionName: 'register',
      args: [PAYEE_SCHEMA, zeroAddress, PAYEE_SCHEMA_REVOCABLE],
    }),
  };
}

interface LogLike {
  address: Address;
  topics: readonly Hex[];
  data: Hex;
}

/**
 * The attestation UID in a receipt, but only if the canonical EAS contract
 * emitted Attested for OUR schema, from the expected attester, to the
 * expected recipient. Anything else in the receipt is ignored.
 */
export function findAttestation(
  logs: readonly LogLike[],
  expect: { attester: Address; recipient: Address },
): Hex | null {
  for (const log of logs) {
    if (!sameAddress(log.address, EAS_ADDRESS)) continue;
    try {
      const e = decodeEventLog({
        abi: EAS_ABI,
        data: log.data,
        topics: log.topics as [Hex, ...Hex[]],
      });
      if (
        e.eventName === 'Attested' &&
        e.args.schemaUID === PAYEE_SCHEMA_UID &&
        sameAddress(e.args.attester, expect.attester) &&
        sameAddress(e.args.recipient, expect.recipient)
      ) {
        return e.args.uid;
      }
    } catch {
      // Not an EAS event we know: ignore.
    }
  }
  return null;
}

/** Same rules for a revocation of a specific stamp. */
export function findRevocation(
  logs: readonly LogLike[],
  expect: { attester: Address; uid: Hex },
): boolean {
  return logs.some((log) => {
    if (!sameAddress(log.address, EAS_ADDRESS)) return false;
    try {
      const e = decodeEventLog({
        abi: EAS_ABI,
        data: log.data,
        topics: log.topics as [Hex, ...Hex[]],
      });
      return (
        e.eventName === 'Revoked' &&
        e.args.schemaUID === PAYEE_SCHEMA_UID &&
        e.args.uid === expect.uid &&
        sameAddress(e.args.attester, expect.attester)
      );
    } catch {
      return false;
    }
  });
}

export function easscanUrl(uid: Hex): string {
  return `${EASSCAN_BASE_URL}/attestation/view/${uid}`;
}

/**
 * After the verified address changed, keep the old address's stamp as stale
 * so the payer is asked to revoke it. Same address, or no stamp: unchanged.
 */
export function carryStaleAttestation(before: Payee, after: Payee, now: number): Payee {
  const old = before.verified;
  if (!old?.attestation) return after;
  if (after.verified && sameAddress(after.verified.address, old.address)) return after;
  return {
    ...after,
    staleAttestations: [
      ...(after.staleAttestations ?? []),
      { uid: old.attestation.uid, address: old.address, since: now },
    ],
  };
}

/** Remove a stamp from the stale list once its revocation is confirmed onchain. */
export function dropStaleAttestation(payee: Payee, uid: Hex): Payee {
  return {
    ...payee,
    staleAttestations: (payee.staleAttestations ?? []).filter((s) => s.uid !== uid),
  };
}
