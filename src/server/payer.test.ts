import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_BATCH_TOTAL_USDC, DEMO_ORG } from '@/fixtures/payeeDemo';
import { configuredPayer, demoBatchTotal, demoSeed } from './payer';

const REAL = '0x9999900000000000000000000000000000011111';

describe('configured payer (D31)', () => {
  it('uses DEMO_PAYER_ADDRESS when it is a valid address', () => {
    expect(configuredPayer({ DEMO_PAYER_ADDRESS: REAL })).toBe(REAL);
    expect(demoSeed({ DEMO_PAYER_ADDRESS: REAL }).org.payerAddress).toBe(REAL);
  });

  it('falls back to the synthetic placeholder when unset or invalid', () => {
    expect(configuredPayer({})).toBe(DEMO_ORG.payerAddress);
    expect(configuredPayer({ DEMO_PAYER_ADDRESS: 'not-an-address' })).toBe(DEMO_ORG.payerAddress);
  });

  it('reads DEMO_BATCH_TOTAL_USDC, defaulting to 24 when unset or invalid', () => {
    expect(demoBatchTotal({ DEMO_BATCH_TOTAL_USDC: '60' })).toBe(60);
    for (const bad of [undefined, '', '0', '-5', 'abc', '1e9'])
      expect(demoBatchTotal({ DEMO_BATCH_TOTAL_USDC: bad })).toBe(DEFAULT_DEMO_BATCH_TOTAL_USDC);
  });
});
