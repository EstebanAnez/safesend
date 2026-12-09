import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeFunctionData, erc20Abi } from 'viem';
import { describe, expect, it } from 'vitest';
import { CANONICAL_USDC } from '../src/config/chain';
import { DEMO_ATTACK, verifiedAddress } from '../src/fixtures/payeeDemo';
import { DEMO_PAYER, planStaging } from './stage-attack-lib';

describe('attack staging plan (S15)', () => {
  it('moves nothing, on testnet USDC, from our own payer to the sample batch’s lookalike', () => {
    const r = planStaging([]);
    if (!r.ok) throw new Error(r.problem);
    expect(r.plan.to).toBe(CANONICAL_USDC.address);
    expect(r.plan.imitated).toBe(verifiedAddress('textiles-sucre'));
    expect(r.plan.lookalike).toBe(DEMO_ATTACK.textilesLookalike);
    expect(r.plan.matching).toEqual({ start: 4, end: 4 });
    expect(decodeFunctionData({ abi: erc20Abi, data: r.plan.data })).toEqual({
      functionName: 'transferFrom',
      args: [DEMO_PAYER, r.plan.lookalike, 0n],
    });
  });

  it('has no way to send: every flag that asks is refused', () => {
    for (const flag of ['--send', '--live', '--execute', '--private-key', '--dry-run=false'])
      expect(planStaging([flag]).ok).toBe(false);
    const source = ['stage-attack.ts', 'stage-attack-lib.ts']
      .map((f) => readFileSync(join(__dirname, f), 'utf8'))
      .join('\n');
    expect(source).not.toMatch(
      /createWalletClient|writeContract|sendTransaction|sendRawTransaction|privateKeyToAccount|process\.env/,
    );
  });

  it('refuses the victim as the staging wallet, and bad addresses', () => {
    expect(planStaging(['--from', DEMO_PAYER]).ok).toBe(false);
    expect(planStaging(['--from', '0x123']).ok).toBe(false);
  });
});
