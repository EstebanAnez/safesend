import { DemoShell } from '@/components/DemoShell/DemoShell';
import { VerifyClient } from './VerifyClient';

export const metadata = { title: 'Verify your wallet · SafeSend Payee Check' };

export default async function VerifyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <DemoShell maxWidth={560} nav={false}>
      <VerifyClient token={token} />
    </DemoShell>
  );
}
