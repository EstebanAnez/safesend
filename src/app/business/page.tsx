import { DemoShell } from '@/components/DemoShell/DemoShell';
import { PayeeDashboard } from '@/components/PayeeCheck/PayeeDashboard';

export const metadata = { title: 'Payee Check · SafeSend' };

export default function BusinessPage() {
  return (
    <DemoShell>
      <PayeeDashboard />
    </DemoShell>
  );
}
