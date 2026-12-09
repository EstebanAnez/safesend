import { PayerShell } from '@/components/PayeeCheck/PayerShell';
import { PresenterMode } from '@/components/PayeeCheck/PresenterMode';

export const metadata = { title: 'Presenter mode · SafeSend Payee Check' };

export default function PresentPage() {
  return (
    <PayerShell>
      <PresenterMode />
    </PayerShell>
  );
}
