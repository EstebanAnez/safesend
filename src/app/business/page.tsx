import { PayeeDashboard } from '@/components/PayeeCheck/PayeeDashboard';
import { PayerShell } from '@/components/PayeeCheck/PayerShell';

export const metadata = { title: 'Payee Check · SafeSend' };

export default function BusinessPage() {
  return (
    <PayerShell>
      <PayeeDashboard />
    </PayerShell>
  );
}
