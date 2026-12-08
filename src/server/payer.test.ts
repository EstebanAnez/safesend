import { describe, expect, it } from 'vitest';
import { DEMO_ORG } from '@/fixtures/payeeDemo';
import { configuredPayer, demoSeed } from './payer';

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
});
