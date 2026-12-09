import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PayMode, PayPhase } from '@/payee/payFlow';
import { a } from '@/test/builders';
import { renderWithTheme } from '@/test/render';
import { PayPanel } from './PayPanel';
import type { BatchRow } from './PayoutRowCard';

const PAYER = a('d4a1e0b6c2f39a7845e1d0c3b9f27a6e5c4d8b19');
const OTHER = a('9999900000000000000000000000000000011111');

const wallet = {
  address: undefined as `0x${string}` | undefined,
  kind: null,
  options: [
    { uid: 'mm', label: 'MetaMask', kind: 'browser' as const },
    { uid: 'cb', label: 'Coinbase Wallet', kind: 'coinbase' as const },
  ],
  connecting: false,
  connectWallet: vi.fn(async () => null),
  disconnect: vi.fn(),
  ensureChain: vi.fn(),
  signTypedData: vi.fn(),
};
const batch = {
  phase: { kind: 'idle' } as PayPhase,
  pay: vi.fn(async (): Promise<PayPhase> => ({ kind: 'idle' })),
  reset: vi.fn(),
  mode: 'one-approval' as PayMode | null,
  switchToPerRow: vi.fn(),
};
vi.mock('@/hooks/useWallet', () => ({ useWallet: () => wallet }));
vi.mock('@/hooks/usePayBatch', () => ({ usePayBatch: () => batch }));

const rows: BatchRow[] = [
  {
    key: '1',
    name: 'Textiles Sucre SRL',
    address: a('abcde00000000000000000000000000000098765'),
    amount: 1_200_000_000n,
    memo: '',
    result: null,
  },
  {
    key: '2',
    name: 'Café Yungas',
    address: a('1234500000000000000000000000000000054321'),
    amount: 260_000_000n,
    memo: '',
    result: null,
  },
];

function setup() {
  const onPaid = vi.fn();
  renderWithTheme(
    <PayPanel
      rows={rows}
      payer={PAYER}
      checkBatch={vi.fn()}
      recordExecution={vi.fn()}
      onPaid={onPaid}
    />,
  );
  return { onPaid };
}

const payButton = () => screen.getByRole('button', { name: /Pay 2 rows \(1,460 USDC\)/ });

beforeEach(() => {
  wallet.address = undefined;
  batch.phase = { kind: 'idle' };
  batch.mode = 'one-approval';
  batch.pay.mockReset();
});

describe('PayPanel (D31)', () => {
  it('asks for the payer wallet before paying', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Connect MetaMask' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Connect Coinbase Wallet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Coinbase issue #363' })).toHaveAttribute(
      'href',
      'https://github.com/base/account-sdk/issues/363',
    );
    expect(payButton()).toBeDisabled();
  });

  it('refuses a wallet that is not the payer, with a message not only a color', () => {
    wallet.address = OTHER;
    setup();
    expect(screen.getByRole('alert')).toHaveTextContent('This is not the payer wallet');
    expect(payButton()).toBeDisabled();
  });

  it('pays the rows from the payer wallet and reports what was paid', async () => {
    wallet.address = PAYER;
    batch.pay.mockResolvedValue({
      kind: 'done',
      outcome: {
        transactions: [{ txHash: '0xabc', link: 'https://x/tx/0xabc', status: 'recorded' }],
        paidKeys: ['1', '2'],
        unpaidKeys: [],
      },
    });
    const { onPaid } = setup();
    await userEvent.click(payButton());
    expect(batch.pay).toHaveBeenCalledWith([
      expect.objectContaining({ key: '1', amount: 1_200_000_000n }),
      expect.objectContaining({ key: '2', amount: 260_000_000n }),
    ]);
    expect(onPaid).toHaveBeenCalledWith([
      { key: '1', link: 'https://x/tx/0xabc' },
      { key: '2', link: 'https://x/tx/0xabc' },
    ]);
  });

  it('says nothing was sent when a row changed before signing', () => {
    wallet.address = PAYER;
    batch.phase = {
      kind: 'aborted',
      problems: [{ key: '2', name: 'Café Yungas', reason: 'It is now HOLD, not ALLOW.' }],
    };
    setup();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Nothing was sent');
    expect(alert).toHaveTextContent('Café Yungas: It is now HOLD, not ALLOW.');
  });

  it('flags rows the transaction did not pay, and links the transaction', () => {
    wallet.address = PAYER;
    batch.phase = {
      kind: 'done',
      outcome: {
        transactions: [
          { txHash: '0xabcdef1234', link: 'https://x/tx/0xabcdef1234', status: 'recorded' },
        ],
        paidKeys: ['1'],
        unpaidKeys: ['2'],
      },
    };
    setup();
    expect(screen.getByText('Paid: Textiles Sucre SRL.')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Not found in the transaction: Café Yungas',
    );
    expect(screen.getByRole('link', { name: /View transaction/ })).toHaveAttribute(
      'href',
      'https://x/tx/0xabcdef1234',
    );
  });

  it.each<[PayMode, RegExp]>([
    ['one-approval', /pays every row in one approval\.$/],
    ['one-approval-after-upgrade', /after it asks once to upgrade this account to a smart account/],
    ['per-row', /one approval per row \(2 approvals\)/],
  ])('states the approval mode before signing: %s', (mode, text) => {
    wallet.address = PAYER;
    batch.mode = mode;
    setup();
    expect(screen.getByText(text)).toBeInTheDocument();
    if (mode === 'per-row') expect(screen.queryByText(/in one approval/)).toBeNull();
  });

  it('waits to know the approval mode before allowing payment', () => {
    wallet.address = PAYER;
    batch.mode = null;
    setup();
    expect(payButton()).toBeDisabled();
  });

  it('after a declined upgrade, offers one approval per row', async () => {
    wallet.address = PAYER;
    batch.phase = { kind: 'failed', message: 'Nothing was paid.', offerPerRow: true };
    setup();
    await userEvent.click(
      screen.getByRole('button', { name: 'Pay with one approval per row instead' }),
    );
    expect(batch.switchToPerRow).toHaveBeenCalled();
  });
});
