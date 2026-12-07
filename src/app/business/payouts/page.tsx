import { PayerShell } from '@/components/PayeeCheck/PayerShell';
import { PayoutBatch } from '@/components/PayeeCheck/PayoutBatch';

export const metadata = { title: 'Payout check · SafeSend Payee Check' };

export default function PayoutsPage() {
  return (
    <PayerShell>
      <PayoutBatch />
    </PayerShell>
  );
}
