import { PayerShell } from '@/components/PayeeCheck/PayerShell';
import { WalletScanView } from '@/components/WalletScan/WalletScanView';

export const metadata = { title: 'Wallet scan · SafeSend' };

export default function WalletScanPage() {
  return (
    <PayerShell>
      <WalletScanView />
    </PayerShell>
  );
}
