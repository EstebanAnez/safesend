import { ApiDocs } from '@/components/PayeeCheck/ApiDocs';
import { PayerShell } from '@/components/PayeeCheck/PayerShell';

export const metadata = { title: 'API · SafeSend Payee Check' };

export default function ApiPage() {
  return (
    <PayerShell>
      <ApiDocs />
    </PayerShell>
  );
}
