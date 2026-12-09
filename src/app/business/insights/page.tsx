import { PayerShell } from '@/components/PayeeCheck/PayerShell';
import { RiskDashboard } from '@/components/PayeeCheck/RiskDashboard';

export const metadata = { title: 'Risk dashboard · SafeSend Payee Check' };

export default function InsightsPage() {
  return (
    <PayerShell>
      <RiskDashboard />
    </PayerShell>
  );
}
