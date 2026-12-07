import { AuditLogView } from '@/components/PayeeCheck/AuditLogView';
import { PayerShell } from '@/components/PayeeCheck/PayerShell';

export const metadata = { title: 'Audit log · SafeSend Payee Check' };

export default function AuditPage() {
  return (
    <PayerShell>
      <AuditLogView />
    </PayerShell>
  );
}
