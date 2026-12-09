import {
  decodeAbiParameters,
  decodeFunctionData,
  encodeAbiParameters,
  encodeEventTopics,
  keccak256,
  parseAbiParameters,
  toHex,
  zeroAddress,
} from 'viem';
import type { Address, Hex } from 'viem';
import { describe, expect, it } from 'vitest';
import { a, USER } from '@/test/builders';
import {
  buildAttestCall,
  buildRegisterSchemaCall,
  buildRevokeCall,
  carryStaleAttestation,
  checkPublishable,
  dropStaleAttestation,
  EAS_ABI,
  EAS_ADDRESS,
  findAttestation,
  findRevocation,
  PAYEE_SCHEMA,
  PAYEE_SCHEMA_UID,
  payeeRef,
  withAttestationSalt,
  SCHEMA_REGISTRY_ABI,
  SCHEMA_REGISTRY_ADDRESS,
} from './attestation';
import type { Org, Payee } from './types';

const org: Org = { id: 'andes-imports', name: 'Andes Imports LLC', payerAddress: USER };
const WALLET = a('abcde00000000000000000000000000000098765');
const SIG = '0xdeadbeef' as Hex;
const UID = `0x${'11'.repeat(32)}` as Hex;
const SALT = `0x${'5a'.repeat(32)}` as Hex;

const payee = (over: Partial<NonNullable<Payee['verified']>> | null = {}): Payee => ({
  id: 'textiles',
  orgId: org.id,
  name: 'Textiles Sucre SRL',
  verified:
    over === null
      ? null
      : {
          address: WALLET,
          verifiedAt: 1_800_000_000,
          method: 'signature',
          signature: SIG,
          ...over,
        },
  pendingChange: null,
  attestationSalt: SALT,
  createdAt: 1_800_000_000,
});

function attestedLog(
  args: { recipient: Address; attester: Address; uid: Hex; schemaUID: Hex },
  address: Address = EAS_ADDRESS,
  eventName: 'Attested' | 'Revoked' = 'Attested',
) {
  return {
    address,
    topics: encodeEventTopics({
      abi: EAS_ABI,
      eventName,
      args: { recipient: args.recipient, attester: args.attester, schemaUID: args.schemaUID },
    }) as Hex[],
    data: encodeAbiParameters(parseAbiParameters('bytes32'), [args.uid]),
  };
}

describe('EAS payee stamp (D34)', () => {
  it('only a signature verification that is not yet onchain can be published', () => {
    expect(checkPublishable(payee())).toBeNull();
    expect(checkPublishable(payee(null))).toBe('not-verified');
    expect(checkPublishable(payee({ method: 'manual', signature: undefined }))).toBe(
      'not-signature',
    );
    expect(checkPublishable(payee({ method: 'seeded', signature: undefined }))).toBe(
      'not-signature',
    );
    expect(checkPublishable(payee({ attestation: { uid: UID, txHash: UID, attestedAt: 1 } }))).toBe(
      'already-published',
    );
  });

  it('attests to the verified wallet under our schema, with no names in the data', () => {
    const call = buildAttestCall(org, payee());
    expect(call.to).toBe(EAS_ADDRESS);
    const { functionName, args } = decodeFunctionData({ abi: EAS_ABI, data: call.data });
    expect(functionName).toBe('attest');
    const req = args?.[0] as {
      schema: Hex;
      data: { recipient: Address; revocable: boolean; expirationTime: bigint; data: Hex };
    };
    expect(req.schema).toBe(PAYEE_SCHEMA_UID);
    expect(req.data).toMatchObject({ recipient: WALLET, revocable: true, expirationTime: 0n });
    const [ref, method, at, sigHash] = decodeAbiParameters(
      parseAbiParameters(PAYEE_SCHEMA),
      req.data.data,
    );
    expect(ref).toBe(payeeRef(SALT, org.id, 'textiles'));
    expect(method).toBe('signature');
    expect(at).toBe(1_800_000_000n);
    expect(sigHash).toBe(keccak256(SIG));
    expect(req.data.data).not.toContain(Buffer.from('Textiles').toString('hex'));
  });

  it('salts the payee reference, so a guessed name does not match it', () => {
    const unsalted = keccak256(toHex(`safesend:${org.id}:textiles`));
    expect(payeeRef(SALT, org.id, 'textiles')).not.toBe(unsalted);
    expect(payeeRef(SALT, org.id, 'textiles')).not.toBe(
      payeeRef(`0x${'00'.repeat(32)}`, org.id, 'textiles'),
    );
  });

  it('refuses to build a stamp without a salt, and keeps an existing salt', () => {
    expect(() => buildAttestCall(org, { ...payee(), attestationSalt: undefined })).toThrow(/salt/);
    const fresh = `0x${'01'.repeat(32)}` as Hex;
    expect(withAttestationSalt(payee(), fresh).attestationSalt).toBe(SALT);
    expect(
      withAttestationSalt({ ...payee(), attestationSalt: undefined }, fresh).attestationSalt,
    ).toBe(fresh);
  });

  it('registers the exact schema the UID is derived from', () => {
    const call = buildRegisterSchemaCall();
    expect(call.to).toBe(SCHEMA_REGISTRY_ADDRESS);
    const { args } = decodeFunctionData({ abi: SCHEMA_REGISTRY_ABI, data: call.data });
    expect(args).toEqual([PAYEE_SCHEMA, zeroAddress, true]);
  });

  it('revokes a stamp under our schema', () => {
    const { functionName, args } = decodeFunctionData({
      abi: EAS_ABI,
      data: buildRevokeCall(UID).data,
    });
    expect(functionName).toBe('revoke');
    expect(args?.[0]).toEqual({ schema: PAYEE_SCHEMA_UID, data: { uid: UID, value: 0n } });
  });

  describe('reading a receipt', () => {
    const good = { recipient: WALLET, attester: USER, uid: UID, schemaUID: PAYEE_SCHEMA_UID };
    const expectAt = { attester: USER, recipient: WALLET };

    it('finds our attestation', () => {
      expect(findAttestation([attestedLog(good)], expectAt)).toBe(UID);
    });

    it('ignores look-alikes: another contract, schema, attester or recipient', () => {
      const other = a('9999900000000000000000000000000000000001');
      const fakes = [
        attestedLog(good, other),
        attestedLog({ ...good, schemaUID: `0x${'22'.repeat(32)}` }),
        attestedLog({ ...good, attester: other }),
        attestedLog({ ...good, recipient: other }),
        { address: EAS_ADDRESS, topics: [`0x${'33'.repeat(32)}` as Hex], data: '0x' as Hex },
      ];
      expect(findAttestation(fakes, expectAt)).toBeNull();
    });

    it('confirms a revocation of that exact stamp', () => {
      const log = attestedLog(good, EAS_ADDRESS, 'Revoked');
      expect(findRevocation([log], { attester: USER, uid: UID })).toBe(true);
      expect(findRevocation([log], { attester: USER, uid: `0x${'44'.repeat(32)}` })).toBe(false);
      expect(findRevocation([attestedLog(good)], { attester: USER, uid: UID })).toBe(false);
    });
  });
});

describe('stale stamps after an address change', () => {
  const NEW = a('9f8e7d6c5b4a39281706f5e4d3c2b1a0918273ff');
  const stamped = payee({ attestation: { uid: UID, txHash: UID, attestedAt: 1 } });
  const moved: Payee = {
    ...stamped,
    verified: { address: NEW, verifiedAt: 2, method: 'signature', signature: SIG },
  };

  it('keeps the old stamp as stale when the address changes', () => {
    const after = carryStaleAttestation(stamped, moved, 5);
    expect(after.staleAttestations).toEqual([{ uid: UID, address: WALLET, since: 5 }]);
    expect(dropStaleAttestation(after, UID).staleAttestations).toEqual([]);
  });

  it('does nothing without a stamp, or when the address is the same', () => {
    expect(carryStaleAttestation(payee(), moved, 5).staleAttestations).toBeUndefined();
    expect(carryStaleAttestation(stamped, stamped, 5).staleAttestations).toBeUndefined();
  });
});
